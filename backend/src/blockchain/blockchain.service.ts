import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ethers } from 'ethers';

// SupplyChain ABI (matching contracts/SupplyChain.sol)
const SUPPLY_CHAIN_ABI = [
  'function registerOrganization(address _orgAddress, string memory _name, uint8 _orgType) external',
  'function createBatch(string memory _batchCode, bytes32 _productIdHash, uint256 _quantity, string memory _originLocation, bytes32 _initialEventHash) external',
  'function initiateTransfer(string memory _batchCode, address _to) external',
  'function acceptTransfer(string memory _batchCode) external',
  'function recordEvent(string memory _batchCode, uint8 _eventType, bytes32 _eventHash, string memory _location) external',
  'function recallBatch(string memory _batchCode, string memory _reason) external',
  'function markBatchAffected(string memory _batchCode) external',
  'function canTransfer(string memory _batchCode) external view returns (bool)',
  'function getBatch(string memory _batchCode) external view returns (string memory batchCode, bytes32 productIdHash, uint256 quantity, uint8 status, address creator, address currentCustodian, uint256 createdAt, uint256 updatedAt)',
  'function getEventHistory(string memory _batchCode) external view returns (tuple(uint8 eventType, bytes32 eventHash, uint256 timestamp, address recordedBy, string location)[])',
];

@Injectable()
export class BlockchainService {
  private readonly logger = new Logger(BlockchainService.name);
  private provider: ethers.JsonRpcProvider | null = null;
  private wallet: ethers.Wallet | null = null;
  private contract: ethers.Contract | null = null;
  private isEnabled = false;

  constructor(private configService: ConfigService) {
    this.initContract();
  }

  private initContract() {
    const rpcUrl = this.configService.get<string>('BLOCKCHAIN_RPC_URL');
    const privateKey = this.configService.get<string>('BLOCKCHAIN_PRIVATE_KEY');
    const contractAddress = this.configService.get<string>('BLOCKCHAIN_CONTRACT_ADDRESS');

    if (rpcUrl && privateKey && contractAddress) {
      try {
        this.provider = new ethers.JsonRpcProvider(rpcUrl);
        this.wallet = new ethers.Wallet(privateKey, this.provider);
        this.contract = new ethers.Contract(contractAddress, SUPPLY_CHAIN_ABI, this.wallet);
        this.isEnabled = true;
        this.logger.log(`Blockchain provider connected to ${rpcUrl} with contract at ${contractAddress}`);
      } catch (error) {
        this.logger.warn(`Failed to initialize blockchain provider: ${error.message}. Running in off-chain cryptographic mode.`);
        this.isEnabled = false;
      }
    } else {
      this.logger.log('Blockchain environment variables not fully configured. Using off-chain cryptographic SHA-256 anchoring.');
    }
  }

  isBlockchainActive(): boolean {
    return this.isEnabled && this.contract !== null;
  }

  async createBatch(
    batchCode: string,
    productId: string,
    quantity: number,
    originLocation: string,
    initialEventHash: string,
  ): Promise<string | null> {
    if (!this.isBlockchainActive()) return null;
    try {
      const prodHash = ethers.keccak256(ethers.toUtf8Bytes(productId));
      const evtHash = initialEventHash.startsWith('0x')
        ? initialEventHash
        : ethers.keccak256(ethers.toUtf8Bytes(initialEventHash));

      const tx = await this.contract!.createBatch(
        batchCode,
        prodHash,
        Math.floor(quantity),
        originLocation,
        evtHash,
      );
      const receipt = await tx.wait();
      return receipt.hash;
    } catch (error) {
      this.logger.error(`Failed to anchor createBatch on-chain: ${error.message}`);
      return null;
    }
  }

  async recordEvent(
    batchCode: string,
    eventType: number,
    eventHash: string,
    location: string,
  ): Promise<string | null> {
    if (!this.isBlockchainActive()) return null;
    try {
      const formattedHash = eventHash.startsWith('0x')
        ? eventHash
        : ethers.keccak256(ethers.toUtf8Bytes(eventHash));

      const tx = await this.contract!.recordEvent(
        batchCode,
        eventType,
        formattedHash,
        location || '',
      );
      const receipt = await tx.wait();
      return receipt.hash;
    } catch (error) {
      this.logger.error(`Failed to anchor recordEvent on-chain: ${error.message}`);
      return null;
    }
  }

  async recallBatch(batchCode: string, reason: string): Promise<string | null> {
    if (!this.isBlockchainActive()) return null;
    try {
      const tx = await this.contract!.recallBatch(batchCode, reason);
      const receipt = await tx.wait();
      return receipt.hash;
    } catch (error) {
      this.logger.error(`Failed to anchor recallBatch on-chain: ${error.message}`);
      return null;
    }
  }

  async markBatchAffected(batchCode: string): Promise<string | null> {
    if (!this.isBlockchainActive()) return null;
    try {
      const tx = await this.contract!.markBatchAffected(batchCode);
      const receipt = await tx.wait();
      return receipt.hash;
    } catch (error) {
      this.logger.error(`Failed to anchor markBatchAffected on-chain: ${error.message}`);
      return null;
    }
  }

  async canTransfer(batchCode: string): Promise<boolean> {
    if (!this.isBlockchainActive()) return true;
    try {
      return await this.contract!.canTransfer(batchCode);
    } catch (error) {
      this.logger.warn(`Could not check on-chain canTransfer: ${error.message}`);
      return true;
    }
  }
}
