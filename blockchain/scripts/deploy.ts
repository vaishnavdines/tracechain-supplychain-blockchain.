import { ethers } from "hardhat";

async function main() {
  console.log("\n🔗 Deploying TraceChain SupplyChain contract...\n");

  const [deployer] = await ethers.getSigners();
  console.log("Deployer address:", deployer.address);
  console.log("Deployer balance:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "ETH");

  const SupplyChain = await ethers.getContractFactory("SupplyChain");
  const supplyChain = await SupplyChain.deploy();
  await supplyChain.waitForDeployment();

  const address = await supplyChain.getAddress();
  console.log("\n✅ SupplyChain deployed to:", address);
  console.log("\nAdd this to your .env file:");
  console.log(`SUPPLY_CHAIN_CONTRACT_ADDRESS=${address}\n`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
