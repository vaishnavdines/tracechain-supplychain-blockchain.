// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title SupplyChain
 * @notice Core smart contract for TraceChain supply chain traceability.
 * @dev Manages batch lifecycle, custody transfers, event anchoring, and recall enforcement.
 * 
 * ON-CHAIN DATA (what this contract stores):
 * - Batch status (ACTIVE, SPLIT, CONSUMED, RECALLED, AFFECTED)
 * - Batch custodian (Ethereum address of current holder)
 * - Event hashes (SHA256 of off-chain event data for tamper detection)
 * - Organization registration
 * - Recall records
 * 
 * OFF-CHAIN DATA (stored in PostgreSQL):
 * - Full event details, product descriptions, user accounts, lineage graph
 * - Why? Too large/expensive for on-chain storage, and complex queries (recursive CTE) aren't possible on-chain.
 */
contract SupplyChain {
    // ============================================================
    //                        ENUMS
    // ============================================================
    
    enum BatchStatus {
        NONE,       // Default uninitialized
        ACTIVE,     // Normal operational state
        SPLIT,      // Batch has been split into children
        CONSUMED,   // Batch was consumed in a merge
        RECALLED,   // Batch is directly recalled
        AFFECTED    // Batch is affected by an upstream recall
    }

    enum OrgType {
        NONE,
        SUPPLIER,
        MANUFACTURER,
        DISTRIBUTOR,
        WAREHOUSE,
        RETAILER
    }

    // ============================================================
    //                        STRUCTS
    // ============================================================
    
    struct BatchRecord {
        bytes32 batchId;        // Unique identifier (hash of off-chain batch UUID)
        address creator;        // Organization that created the batch
        address custodian;      // Current holder of the batch
        BatchStatus status;     // Current lifecycle status
        uint256 quantity;       // Quantity in the batch
        uint256 createdAt;      // Block timestamp of creation
        uint256 eventCount;     // Number of events recorded
    }

    struct OrgRecord {
        address orgAddress;
        OrgType orgType;
        bool isRegistered;
    }

    // ============================================================
    //                        CUSTOM ERRORS
    // ============================================================
    
    /// @notice Thrown when caller is not the contract owner
    error NotOwner();
    /// @notice Thrown when organization is not registered
    error OrgNotRegistered();
    /// @notice Thrown when organization is already registered
    error OrgAlreadyRegistered();
    /// @notice Thrown when batch already exists
    error BatchAlreadyExists();
    /// @notice Thrown when batch does not exist
    error BatchNotFound();
    /// @notice Thrown when caller is not the batch custodian
    error NotCustodian();
    /// @notice Thrown when batch is recalled and cannot be transferred
    error BatchIsRecalled();
    /// @notice Thrown when batch is not in ACTIVE status
    error BatchNotActive();
    /// @notice Thrown when batch is already recalled
    error AlreadyRecalled();

    // ============================================================
    //                        EVENTS
    // ============================================================
    
    event OrganizationRegistered(address indexed orgAddress, OrgType orgType);
    event BatchCreated(bytes32 indexed batchId, address indexed creator, uint256 quantity);
    event BatchTransferred(bytes32 indexed batchId, address indexed from, address indexed to);
    event BatchStatusUpdated(bytes32 indexed batchId, BatchStatus newStatus);
    event EventRecorded(bytes32 indexed batchId, bytes32 eventHash, uint256 eventIndex);
    event RecallInitiated(bytes32 indexed batchId, address indexed initiator, string reason);
    event BatchAffectedByRecall(bytes32 indexed batchId, bytes32 indexed recallSourceBatchId);

    // ============================================================
    //                        STATE
    // ============================================================
    
    address public owner;
    
    /// @notice Registered organizations
    mapping(address => OrgRecord) public organizations;
    
    /// @notice All batch records
    mapping(bytes32 => BatchRecord) public batches;
    
    /// @notice Event hashes per batch: batchId => eventIndex => eventHash
    mapping(bytes32 => mapping(uint256 => bytes32)) public batchEvents;

    // ============================================================
    //                        MODIFIERS
    // ============================================================
    
    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier onlyRegistered() {
        if (!organizations[msg.sender].isRegistered) revert OrgNotRegistered();
        _;
    }

    modifier batchExists(bytes32 _batchId) {
        if (batches[_batchId].status == BatchStatus.NONE) revert BatchNotFound();
        _;
    }

    modifier onlyCustodian(bytes32 _batchId) {
        if (batches[_batchId].custodian != msg.sender) revert NotCustodian();
        _;
    }

    // ============================================================
    //                        CONSTRUCTOR
    // ============================================================
    
    constructor() {
        owner = msg.sender;
    }

    // ============================================================
    //                    ORGANIZATION MANAGEMENT
    // ============================================================
    
    /**
     * @notice Register a new organization on the blockchain
     * @param _orgAddress The Ethereum address representing this organization
     * @param _orgType The type of organization (Supplier, Manufacturer, etc.)
     */
    function registerOrganization(
        address _orgAddress,
        OrgType _orgType
    ) external onlyOwner {
        if (organizations[_orgAddress].isRegistered) revert OrgAlreadyRegistered();
        
        organizations[_orgAddress] = OrgRecord({
            orgAddress: _orgAddress,
            orgType: _orgType,
            isRegistered: true
        });
        
        emit OrganizationRegistered(_orgAddress, _orgType);
    }

    // ============================================================
    //                      BATCH MANAGEMENT
    // ============================================================
    
    /**
     * @notice Create a new batch on-chain
     * @param _batchId Unique identifier (keccak256 hash of off-chain UUID)
     * @param _quantity Quantity in the batch
     */
    function createBatch(
        bytes32 _batchId,
        uint256 _quantity
    ) external onlyRegistered {
        if (batches[_batchId].status != BatchStatus.NONE) revert BatchAlreadyExists();
        
        batches[_batchId] = BatchRecord({
            batchId: _batchId,
            creator: msg.sender,
            custodian: msg.sender,
            status: BatchStatus.ACTIVE,
            quantity: _quantity,
            createdAt: block.timestamp,
            eventCount: 0
        });
        
        emit BatchCreated(_batchId, msg.sender, _quantity);
    }

    /**
     * @notice Transfer batch custody to another organization
     * @dev CRITICAL: This function REVERTS if the batch is recalled or affected.
     *      This is the on-chain recall enforcement mechanism.
     * @param _batchId The batch to transfer
     * @param _newCustodian The receiving organization's address
     */
    function transferBatch(
        bytes32 _batchId,
        address _newCustodian
    ) external batchExists(_batchId) onlyCustodian(_batchId) {
        BatchRecord storage batch = batches[_batchId];
        
        // THE KEY ENFORCEMENT: Recalled/affected batches CANNOT be transferred
        if (batch.status == BatchStatus.RECALLED || batch.status == BatchStatus.AFFECTED) {
            revert BatchIsRecalled();
        }
        if (batch.status != BatchStatus.ACTIVE) {
            revert BatchNotActive();
        }
        if (!organizations[_newCustodian].isRegistered) revert OrgNotRegistered();
        
        address previousCustodian = batch.custodian;
        batch.custodian = _newCustodian;
        
        emit BatchTransferred(_batchId, previousCustodian, _newCustodian);
    }

    /**
     * @notice Update batch status (for split, consumed operations)
     * @param _batchId The batch to update
     * @param _newStatus The new status
     */
    function updateBatchStatus(
        bytes32 _batchId,
        BatchStatus _newStatus
    ) external batchExists(_batchId) onlyCustodian(_batchId) {
        batches[_batchId].status = _newStatus;
        emit BatchStatusUpdated(_batchId, _newStatus);
    }

    // ============================================================
    //                      EVENT ANCHORING
    // ============================================================
    
    /**
     * @notice Record an event hash on-chain for tamper detection
     * @dev The actual event data stays off-chain in PostgreSQL.
     *      Only the SHA256 hash is stored here so anyone can verify
     *      that the off-chain data hasn't been modified.
     * @param _batchId The batch this event belongs to
     * @param _eventHash SHA256 hash of the off-chain event data
     */
    function recordEvent(
        bytes32 _batchId,
        bytes32 _eventHash
    ) external batchExists(_batchId) onlyRegistered {
        uint256 index = batches[_batchId].eventCount;
        batchEvents[_batchId][index] = _eventHash;
        batches[_batchId].eventCount++;
        
        emit EventRecorded(_batchId, _eventHash, index);
    }

    // ============================================================
    //                    RECALL ENFORCEMENT
    // ============================================================
    
    /**
     * @notice Initiate a recall for a batch
     * @dev After this call, the batch CANNOT be transferred by anyone.
     *      Only the batch creator or contract owner can initiate recalls.
     * @param _batchId The batch to recall
     * @param _reason Human-readable reason for the recall
     */
    function recallBatch(
        bytes32 _batchId,
        string calldata _reason
    ) external batchExists(_batchId) {
        BatchRecord storage batch = batches[_batchId];
        
        // Only creator or owner can recall
        if (msg.sender != batch.creator && msg.sender != owner) revert NotCustodian();
        if (batch.status == BatchStatus.RECALLED) revert AlreadyRecalled();
        
        batch.status = BatchStatus.RECALLED;
        
        emit RecallInitiated(_batchId, msg.sender, _reason);
        emit BatchStatusUpdated(_batchId, BatchStatus.RECALLED);
    }

    /**
     * @notice Mark a batch as affected by an upstream recall
     * @dev Called by the backend for each downstream batch found via graph traversal.
     *      After this call, the batch CANNOT be transferred.
     * @param _batchId The downstream batch to mark as affected
     * @param _recallSourceBatchId The original recalled batch (for audit trail)
     */
    function markBatchAffected(
        bytes32 _batchId,
        bytes32 _recallSourceBatchId
    ) external batchExists(_batchId) {
        // Only owner (backend service) can mark batches as affected
        if (msg.sender != owner) revert NotOwner();
        
        BatchRecord storage batch = batches[_batchId];
        if (batch.status == BatchStatus.RECALLED || batch.status == BatchStatus.AFFECTED) {
            return; // Already handled, idempotent
        }
        
        batch.status = BatchStatus.AFFECTED;
        
        emit BatchAffectedByRecall(_batchId, _recallSourceBatchId);
        emit BatchStatusUpdated(_batchId, BatchStatus.AFFECTED);
    }

    // ============================================================
    //                      VIEW FUNCTIONS
    // ============================================================
    
    /**
     * @notice Get batch details
     */
    function getBatch(bytes32 _batchId) external view returns (BatchRecord memory) {
        return batches[_batchId];
    }

    /**
     * @notice Get a specific event hash for a batch
     */
    function getEventHash(
        bytes32 _batchId,
        uint256 _eventIndex
    ) external view returns (bytes32) {
        return batchEvents[_batchId][_eventIndex];
    }

    /**
     * @notice Check if a batch is transferable
     * @return true if the batch can be transferred, false otherwise
     */
    function isBatchTransferable(bytes32 _batchId) external view returns (bool) {
        BatchRecord storage batch = batches[_batchId];
        return batch.status == BatchStatus.ACTIVE;
    }

    /**
     * @notice Check if an organization is registered
     */
    function isOrgRegistered(address _org) external view returns (bool) {
        return organizations[_org].isRegistered;
    }
}
