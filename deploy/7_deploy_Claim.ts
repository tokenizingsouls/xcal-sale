import { task } from "hardhat/config";
import BigNumber from "bignumber.js";
import fs from "fs";
import path from "path";

import { getOrCreateConfigFile, setNetworkConfig } from "./utils";

task("deploy-claim", "Deploys the Claim contract").setAction(async (_, { network, ethers, run }) => {
  const config = getOrCreateConfigFile(network.name);

  if (!config.XCAL) throw "No XCAL field in network's config file";
  if (!config.multisig) throw "No multisig field in network's config file";

  const [deployer] = await ethers.getSigners();
  console.log("Deployer: ", deployer.address);

  const Claim = await ethers.getContractFactory("Claim");
  const claim = await Claim.deploy(config.XCAL);
  console.log("Claim deployed at: ", claim.address);
  await claim.deployed();

  config.claim = claim.address;
  setNetworkConfig(network.name, config);

  const { addresses, claimBalances } = getClaimData();
  console.log("Setting claim balances...");
  let tx = await claim.setBalances(addresses, claimBalances);
  await tx.wait();

  console.log("Transferring ownership to the multisig...");
  await (await claim.transferOwnership(config.multisig)).wait();
  if (network.name != "hardhat") {
    console.log("Verifying Claim");
    await run("verify:verify", {
      address: config.claim,
      constructorArguments: [config.XCAL],
    });
  }

  console.log("All done.");
});

const getClaimData = () => {
  const claimData = JSON.parse(fs.readFileSync(path.join(__dirname, "../tasks/data", "claim-amounts.json")).toString());

  const { addresses, balances } = Object.entries(claimData.userData).reduce(
    (memo: any, [address, userClaimData]: any) => {
      memo.addresses = [...memo.addresses, address];
      memo.balances = [...memo.balances, new BigNumber(userClaimData.total).times(1e18).toFixed(0)];
      return memo;
    },
    {
      addresses: [],
      balances: [],
    },
  );
  return { addresses, claimBalances: balances };
};
