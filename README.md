# TraceChain 🔗

> **Enterprise-Grade Dual-Layer Supply Chain Traceability with DAG-Based Recursive Recall Intelligence & Cryptographic EVM Anchoring.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![NestJS](https://img.shields.io/badge/Backend-NestJS%20v11-E0234E?logo=nestjs&logoColor=white)](https://nestjs.com/)
[![Solidity](https://img.shields.io/badge/Smart%20Contracts-Solidity%200.8.24-363636?logo=solidity&logoColor=white)](https://soliditylang.org/)
[![Hardhat](https://img.shields.io/badge/EVM%20Framework-Hardhat-yellow?logo=ethereum&logoColor=black)](https://hardhat.org/)
[![PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL%2016-316192?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![TypeScript](https://img.shields.io/badge/Language-TypeScript%205-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Docker](https://img.shields.io/badge/Infra-Docker%20Compose-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)

---

## 📌 Executive Summary & Motivation

In global food and agricultural supply chains, batch contamination outbreaks (e.g., *E. coli*, Salmonella, heavy metals) present severe safety and financial risks. 

According to Walmart's benchmark food traceability case study:
* **Traditional paper/siloed relational tracing** took **6 days, 18 hours, and 26 minutes** to trace mango provenance back to the source orchard.
* In typical supply chain architectures, recalls are imprecise. Because split and merge transformations are not modeled as directed graphs, manufacturers are forced to issue broad, indiscriminate recalls across entire product lines, resulting in millions of dollars in wasted inventory.

**TraceChain** solves this via a **hybrid dual-layer architecture**:
1. **High-Throughput Relational DAG Layer (PostgreSQL with Recursive CTEs)**: Models complex multi-tier supply chain transformations (batch splits, processing merges, aseptic repackaging) as a Directed Acyclic Graph (DAG) and computes upstream provenance and downstream recall blast-radii in **sub-millisecond single DB round-trips**.
2. **Cryptographic EVM Settlement Layer (Solidity Smart Contracts)**: Anchors cryptographic SHA-256 state hashes of each custody handoff and quality inspection event, while providing an **immutable on-chain transfer guardrail** that prevents downstream transfer of contaminated or affected batches.
3. **Consumer Digital Product Passport (DPP)**: Instant zero-auth public verification endpoint with dynamic QR code generation for on-package scanning.

---

## 🏗️ System Architecture & Dual-Layer Design

```
                               ┌────────────────────────────────────────────────────────┐
                               │                    CONSUMER / PUBLIC                   │
                               │           Scan QR Code / Digital Product Passport      │
                               └───────────────────────────┬────────────────────────────┘
                                                           │ GET /api/public/passport/:code
                                                           ▼
┌─────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                          APPLICATION & API GATEWAY                                              │
│                                           NestJS + TypeScript + JWT                                             │
├────────────────────────────────────────────────────┬────────────────────────────────────────────────────────────┤
│                    RELATIONAL / GRAPH LAYER        │                  DECENTRALIZED ANCHOR LAYER                │
│                     PostgreSQL 16 Engine           │                  Ethereum Virtual Machine (EVM)            │
├────────────────────────────────────────────────────┼────────────────────────────────────────────────────────────┤
│  • Users & Organizations (RBAC)                    │  • SupplyChain.sol Smart Contract                          │
│  • Batch Lineage Graph (Parent-Child DAG)          │  • On-Chain Batch & Organization Registry                  │
│  • Recursive CTEs:                                 │  • Cryptographic SHA-256 Event Root Anchoring              │
│    - Ancestry: Trace upstream ingredients          │  • On-Chain Recall Guardrail (canTransfer Modifier)        │
│    - Descendants: Blast-radius contamination search │  • Instant Transfer Locks on Contaminated Batches          │
│  • IoT Environmental Telemetry (JSONB)             │                                                            │
└────────────────────────────────────────────────────┴────────────────────────────────────────────────────────────┘
```

---

## 💡 The Core Differentiator: Graph Lineage & Recall Intelligence

Most supply chain projects record only linear event logs (`Step 1 -> Step 2 -> Step 3`). In real industry manufacturing, **batches split into smaller lots and merge into processed finished goods**:

```
[ Farm Harvest Batch: 10,000 KG ]
             │
             ├── SPLIT ──> [ Lot 1: 5,000 KG ] ── MERGE ──> [ Aseptic Pulp Batch: 4,200 L ]
             │                                                          │
             └── SPLIT ──> [ Lot 2: 5,000 KG (Fresh Export) ]           └── SPLIT ──> [ 1L Nectar Bottles Batch ]
```

### 1. Upstream Ancestry Traversal (Provenance)
To discover every farm and supplier that contributed to a finished consumer bottle:
```sql
WITH RECURSIVE ancestors AS (
  SELECT bl.parent_batch_id, bl.child_batch_id, bl.type, 1 as depth
  FROM batch_lineage bl
  WHERE bl.child_batch_id = $1
UNION ALL
  SELECT bl.parent_batch_id, bl.child_batch_id, bl.type, a.depth + 1
  FROM batch_lineage bl
  JOIN ancestors a ON bl.child_batch_id = a.parent_batch_id
)
SELECT a.*, b.batch_code, b.quantity, b.status, o.name as origin_org_name
FROM ancestors a
JOIN batches b ON b.id = a.parent_batch_id
JOIN organizations o ON o.id = b.origin_org_id
ORDER BY a.depth DESC;
```

### 2. Downstream Recall Blast-Radius Traversal
When contamination is detected at the farm level, TraceChain traverses all child edges in one query and identifies every affected downstream distributor, processor, and retailer:
```sql
WITH RECURSIVE affected AS (
  SELECT bl.child_batch_id
  FROM batch_lineage bl
  WHERE bl.parent_batch_id = $1
UNION ALL
  SELECT bl.child_batch_id
  FROM batch_lineage bl
  JOIN affected a ON bl.parent_batch_id = a.child_batch_id
)
SELECT DISTINCT b.id, b.batch_code, b.quantity, b.custodian_org_id, o.name as custodian_name
FROM affected a
JOIN batches b ON b.id = a.child_batch_id
JOIN organizations o ON o.id = b.custodian_org_id
WHERE b.status = 'ACTIVE';
```

### 3. Smart Contract Protocol-Level Enforcement
When `recallBatch()` or `markBatchAffected()` is executed on `SupplyChain.sol`:
- The batch's on-chain status transitions from `ACTIVE` (0) to `RECALLED` (3) or `AFFECTED` (4).
- Any attempt to invoke `initiateTransfer()` or `acceptTransfer()` immediately **reverts at the EVM opcode level**:
```solidity
function initiateTransfer(string memory _batchCode, address _to) external onlyRegisteredOrg {
    Batch storage batch = batches[_batchCode];
    require(batch.status == BatchStatus.ACTIVE, "Batch is not active or has been recalled");
    // ...
}
```

---

## ⚡ Comparative Architecture Matrix

| Feature Dimension | Traditional Web2 ERP / SQL | Pure On-Chain Web3 Tracking | TraceChain (Hybrid Architecture) |
|---|---|---|---|
| **Data Storage Cost** | Very Low ($/GB) | Prohibitive ($50+ per event) | **Optimized** (Off-chain relational + on-chain hash roots) |
| **Tamper Resistance** | Vulnerable to DB Admin edits | 100% Immutable | **Cryptographically Verifiable** (SHA-256 anchored) |
| **Lineage Traversal** | Ad-hoc iterative queries | O(N) EVM loops (Gas Limit exhaustion) | **Sub-millisecond Recursive CTEs** |
| **Recall Enforcement** | Soft application-level flags | Smart Contract Reverts | **Dual-Enforced** (DB Transaction + EVM Lock) |
| **Consumer Access** | Gated / Proprietary UI | Requires Web3 Wallet (Metamask) | **Zero-Friction Web2 QR Passport** |

---

## 🚀 Quickstart & Setup Guide

### 1. Prerequisites
- [Node.js](https://nodejs.org/) (v18+ or v20+)
- [Docker & Docker Compose](https://www.docker.com/)
- [Git](https://git-scm.com/)

### 2. Clone and Configure
```bash
git clone https://github.com/YOUR_USERNAME/tracechain.git
cd tracechain

# Copy environment configuration
cp .env.example .env
```

### 3. Launch Database Infrastructure
```bash
docker compose up -d
```
*(Starts PostgreSQL 16 on port `5432` and Redis 7 on port `6379`)*

### 4. Setup and Run Smart Contracts (EVM)
```bash
cd blockchain
npm install
npx hardhat compile
npx hardhat test
```
*Output: 19 unit tests passing for participant registration, batch creation, transfers, event hashing, and recall locks.*

### 5. Setup, Seed and Run Backend (NestJS)
```bash
cd ../backend
npm install

# Seed realistic multi-tier supply chain scenario with users, batches & events
npm run seed

# Start NestJS API Server
npm run start:dev
```

---

## 🧪 Interactive Testing & API Endpoints

Once the backend is started, visit the interactive Swagger OpenAPI UI at:
👉 **`http://localhost:3000/api/docs`**

### Pre-Seeded Test Credentials
| Role | Email | Password | Organization |
|---|---|---|---|
| **System Administrator** | `admin@tracechain.io` | `Password123!` | TraceChain Root |
| **Farm Producer (Supplier)** | `farmer.raj@orchards.com` | `Password123!` | Ratnagiri Organic Orchards |
| **Food Processor (Manufacturer)** | `processor.vikram@apexfoods.com` | `Password123!` | Apex Pure Foods Ltd |
| **Cold Logistics (Distributor)** | `logistics.anil@coldlink.com` | `Password123!` | ColdLink Express Logistics |
| **Supermarket Store (Retailer)** | `retailer.meera@freshmart.com` | `Password123!` | FreshMart Gourmet Supermarkets |

### Key API Endpoints

#### 🔐 Authentication & Organizations
* `POST /api/auth/login` — Authenticate and receive JWT Bearer Token
* `POST /api/auth/register` — Register new participant
* `GET /api/organizations` — List all registered supply chain enterprises

#### 📦 Batches, Lineage & Transformations
* `POST /api/batches` — Create new product batch
* `GET /api/batches/:id/lineage` — **Retrieve full ancestral provenance DAG & downstream lineage**
* `POST /api/batches/:id/split` — Split batch into child lots
* `POST /api/batches/merge` — Merge multiple ingredient batches into processed product

#### 📡 Events & Transfers
* `POST /api/batches/:batchId/events` — Record quality inspection / cold-chain IoT event with SHA-256 hash
* `POST /api/transfers` — Initiate two-party custody handoff
* `POST /api/transfers/:id/accept` — Accept batch custody transfer

#### 🚨 Recall Intelligence
* `POST /api/recalls` — **Initiate recall**: Traverses downstream DAG, marks affected batches `AFFECTED`, locks transfers on-chain, and generates blast-radius impact metrics.
* `GET /api/recalls/:id` — View full recall impact analysis report

#### 📱 Consumer Digital Product Passport (Public - No Auth Required)
* `GET /api/public/passport/:batchCode` — View public provenance journey, quality checkpoints, and tamper verification.
  - *Example Demo URL*: `http://localhost:3000/api/public/passport/TC-2026-PASSPORT-DEMO-01`
* `GET /api/public/passport/:batchCode/qr` — Render high-resolution PNG QR Code for packaging.
  - *Example QR URL*: `http://localhost:3000/api/public/passport/TC-2026-PASSPORT-DEMO-01/qr`

---

## 💬 Interview Defense & System Design Talking Points

When presenting this project in technical engineering interviews, highlight these architectural decisions:

1. **Why PostgreSQL Recursive CTEs over a Graph Database (Neo4j)?**
   - *Answer*: Supply chain batch trees are tree-structured DAGs with low path complexity (depth 5–15). Using PostgreSQL recursive CTEs gives us sub-millisecond graph traversals while keeping transactions atomic with core financial and inventory operations, avoiding the dual-write consistency problem of a separate graph DB.

2. **Why not put all data on Ethereum / Hyperledger Fabric?**
   - *Answer*: Storing high-frequency IoT telemetry (temperatures, GPS timestamps, JSON payloads) directly on-chain is cost-prohibitive on public EVM networks and causes chain bloat. TraceChain follows the enterprise standard: store rich JSON data off-chain in Postgres, compute a cryptographic SHA-256 hash root, and anchor only the 32-byte hash and critical state transitions on-chain.

3. **How does the recall engine guarantee that contaminated food cannot be moved?**
   - *Answer*: The database updates cascade status to `AFFECTED`, while the `BlockchainService` calls `markBatchAffected()` on the smart contract. Even if an actor tries to bypass the backend API, the smart contract's `canTransfer()` check reverts any transfer attempt on the blockchain protocol layer.

---

## 📄 License
Distributed under the MIT License. See [LICENSE](LICENSE) for more information.
