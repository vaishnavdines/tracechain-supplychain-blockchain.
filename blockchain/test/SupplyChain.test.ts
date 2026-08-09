import { expect } from "chai";
import { ethers } from "hardhat";
import { SupplyChain } from "../typechain-types";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";

describe("SupplyChain", function () {
  let supplyChain: SupplyChain;
  let owner: HardhatEthersSigner;
  let supplier: HardhatEthersSigner;
  let manufacturer: HardhatEthersSigner;
  let distributor: HardhatEthersSigner;
  let retailer: HardhatEthersSigner;
  let unauthorized: HardhatEthersSigner;

  // Helper to create a batch ID from a string
  function batchId(name: string): string {
    return ethers.keccak256(ethers.toUtf8Bytes(name));
  }

  beforeEach(async function () {
    [owner, supplier, manufacturer, distributor, retailer, unauthorized] = await ethers.getSigners();

    const SupplyChainFactory = await ethers.getContractFactory("SupplyChain");
    supplyChain = await SupplyChainFactory.deploy();
    await supplyChain.waitForDeployment();

    // Register organizations
    await supplyChain.registerOrganization(supplier.address, 1); // SUPPLIER
    await supplyChain.registerOrganization(manufacturer.address, 2); // MANUFACTURER
    await supplyChain.registerOrganization(distributor.address, 3); // DISTRIBUTOR
    await supplyChain.registerOrganization(retailer.address, 5); // RETAILER
  });

  describe("Organization Management", function () {
    it("should register organizations", async function () {
      expect(await supplyChain.isOrgRegistered(supplier.address)).to.be.true;
      expect(await supplyChain.isOrgRegistered(manufacturer.address)).to.be.true;
      expect(await supplyChain.isOrgRegistered(unauthorized.address)).to.be.false;
    });

    it("should reject duplicate registration", async function () {
      await expect(
        supplyChain.registerOrganization(supplier.address, 1)
      ).to.be.revertedWithCustomError(supplyChain, "OrgAlreadyRegistered");
    });

    it("should only allow owner to register organizations", async function () {
      await expect(
        supplyChain.connect(supplier).registerOrganization(unauthorized.address, 1)
      ).to.be.revertedWithCustomError(supplyChain, "NotOwner");
    });
  });

  describe("Batch Management", function () {
    it("should create a batch", async function () {
      const id = batchId("BATCH-001");
      await expect(supplyChain.connect(supplier).createBatch(id, 5000))
        .to.emit(supplyChain, "BatchCreated")
        .withArgs(id, supplier.address, 5000);

      const batch = await supplyChain.getBatch(id);
      expect(batch.creator).to.equal(supplier.address);
      expect(batch.custodian).to.equal(supplier.address);
      expect(batch.status).to.equal(1); // ACTIVE
      expect(batch.quantity).to.equal(5000);
    });

    it("should reject batch creation from unregistered address", async function () {
      await expect(
        supplyChain.connect(unauthorized).createBatch(batchId("BATCH-X"), 100)
      ).to.be.revertedWithCustomError(supplyChain, "OrgNotRegistered");
    });

    it("should reject duplicate batch IDs", async function () {
      const id = batchId("BATCH-DUP");
      await supplyChain.connect(supplier).createBatch(id, 100);
      await expect(
        supplyChain.connect(supplier).createBatch(id, 200)
      ).to.be.revertedWithCustomError(supplyChain, "BatchAlreadyExists");
    });
  });

  describe("Batch Transfer", function () {
    const id = batchId("BATCH-TRANSFER");

    beforeEach(async function () {
      await supplyChain.connect(supplier).createBatch(id, 1000);
    });

    it("should transfer batch custody", async function () {
      await expect(supplyChain.connect(supplier).transferBatch(id, manufacturer.address))
        .to.emit(supplyChain, "BatchTransferred")
        .withArgs(id, supplier.address, manufacturer.address);

      const batch = await supplyChain.getBatch(id);
      expect(batch.custodian).to.equal(manufacturer.address);
    });

    it("should allow chain of transfers", async function () {
      await supplyChain.connect(supplier).transferBatch(id, manufacturer.address);
      await supplyChain.connect(manufacturer).transferBatch(id, distributor.address);
      await supplyChain.connect(distributor).transferBatch(id, retailer.address);

      const batch = await supplyChain.getBatch(id);
      expect(batch.custodian).to.equal(retailer.address);
    });

    it("should reject transfer from non-custodian", async function () {
      await expect(
        supplyChain.connect(manufacturer).transferBatch(id, distributor.address)
      ).to.be.revertedWithCustomError(supplyChain, "NotCustodian");
    });

    it("should reject transfer to unregistered organization", async function () {
      await expect(
        supplyChain.connect(supplier).transferBatch(id, unauthorized.address)
      ).to.be.revertedWithCustomError(supplyChain, "OrgNotRegistered");
    });
  });

  describe("Event Recording", function () {
    const id = batchId("BATCH-EVENTS");

    beforeEach(async function () {
      await supplyChain.connect(supplier).createBatch(id, 500);
    });

    it("should record event hashes", async function () {
      const eventHash = ethers.keccak256(ethers.toUtf8Bytes("quality-check-data"));
      await expect(supplyChain.connect(supplier).recordEvent(id, eventHash))
        .to.emit(supplyChain, "EventRecorded")
        .withArgs(id, eventHash, 0);

      expect(await supplyChain.getEventHash(id, 0)).to.equal(eventHash);

      const batch = await supplyChain.getBatch(id);
      expect(batch.eventCount).to.equal(1);
    });

    it("should record multiple events", async function () {
      const hash1 = ethers.keccak256(ethers.toUtf8Bytes("event-1"));
      const hash2 = ethers.keccak256(ethers.toUtf8Bytes("event-2"));
      
      await supplyChain.connect(supplier).recordEvent(id, hash1);
      await supplyChain.connect(supplier).recordEvent(id, hash2);

      expect(await supplyChain.getEventHash(id, 0)).to.equal(hash1);
      expect(await supplyChain.getEventHash(id, 1)).to.equal(hash2);
    });
  });

  describe("Recall Enforcement (CORE FEATURE)", function () {
    const sourceId = batchId("BATCH-SOURCE");
    const childId = batchId("BATCH-CHILD");

    beforeEach(async function () {
      // Create a batch and transfer it along the supply chain
      await supplyChain.connect(supplier).createBatch(sourceId, 5000);
      await supplyChain.connect(supplier).transferBatch(sourceId, manufacturer.address);
    });

    it("should allow creator to recall a batch", async function () {
      await expect(
        supplyChain.connect(supplier).recallBatch(sourceId, "E. coli detected")
      )
        .to.emit(supplyChain, "RecallInitiated")
        .withArgs(sourceId, supplier.address, "E. coli detected");

      const batch = await supplyChain.getBatch(sourceId);
      expect(batch.status).to.equal(4); // RECALLED
    });

    it("should PREVENT transfer of a recalled batch", async function () {
      // Recall the batch
      await supplyChain.connect(supplier).recallBatch(sourceId, "Contamination");

      // Try to transfer — this MUST fail
      await expect(
        supplyChain.connect(manufacturer).transferBatch(sourceId, distributor.address)
      ).to.be.revertedWithCustomError(supplyChain, "BatchIsRecalled");
    });

    it("should PREVENT transfer of an affected batch", async function () {
      // Create child batch and mark it as affected
      await supplyChain.connect(manufacturer).createBatch(childId, 500);
      await supplyChain.markBatchAffected(childId, sourceId);

      // Try to transfer — this MUST fail
      await expect(
        supplyChain.connect(manufacturer).transferBatch(childId, distributor.address)
      ).to.be.revertedWithCustomError(supplyChain, "BatchIsRecalled");
    });

    it("should allow owner to mark batches as affected (idempotent)", async function () {
      await supplyChain.connect(manufacturer).createBatch(childId, 500);
      
      // First call
      await supplyChain.markBatchAffected(childId, sourceId);
      const batch1 = await supplyChain.getBatch(childId);
      expect(batch1.status).to.equal(5); // AFFECTED

      // Second call (idempotent — should not revert)
      await supplyChain.markBatchAffected(childId, sourceId);
    });

    it("should only allow owner to mark batches as affected", async function () {
      await supplyChain.connect(manufacturer).createBatch(childId, 500);
      
      await expect(
        supplyChain.connect(supplier).markBatchAffected(childId, sourceId)
      ).to.be.revertedWithCustomError(supplyChain, "NotOwner");
    });

    it("should reject recall from non-creator/non-owner", async function () {
      await expect(
        supplyChain.connect(distributor).recallBatch(sourceId, "Unauthorized")
      ).to.be.revertedWithCustomError(supplyChain, "NotCustodian");
    });
  });

  describe("View Functions", function () {
    it("should check batch transferability", async function () {
      const id = batchId("BATCH-CHECK");
      await supplyChain.connect(supplier).createBatch(id, 100);

      expect(await supplyChain.isBatchTransferable(id)).to.be.true;

      await supplyChain.connect(supplier).recallBatch(id, "Test recall");
      expect(await supplyChain.isBatchTransferable(id)).to.be.false;
    });
  });
});
