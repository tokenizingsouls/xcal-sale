import { task } from "hardhat/config";
import BigNumber from "bignumber.js";
import fs from "fs";
import path from "path";

import { getOrCreateConfigFile } from "./utils";

task("configure-publicRound", "Configures the Public Round contract").setAction(async (_, { network, ethers }) => {
  const config = getOrCreateConfigFile(network.name);
  const configFilePath = path.join(__dirname, "data", network.name + ".json");
  const { userData } = JSON.parse(fs.readFileSync(configFilePath).toString());

  if (!config.publicRound) throw "No publicRound address in network's config file";
  if (!config.publicRoundStartTimestamp) throw "No publicRoundStartTimestamp field in network's config file";
  if (!config.publicRoundEndTimestamp) throw "No publicRoundEndTimestamp field in network's config file";
  if (!config.multisig) throw "No multisig field in network's config file";
  if (!config.sbt) throw "No sbt field in network's config file";

  const addresses: string[] = [],
    amounts: string[] = [];
  Object.entries(userData).forEach(([address, values]: any[]) => {
    if (new BigNumber(values.purchasedTokens).gt(0)) {
      addresses.push(address);
      amounts.push(new BigNumber(values.purchasedTokens).times("0.5").div("0.369").times(1e18).toFixed(0));
    }
  });
  console.log({ addresses: addresses.length, amounts: amounts.length }, addresses[0], amounts[0]);

  const [deployer] = await ethers.getSigners();
  console.log("Deployer: ", deployer.address);

  const publicRound = await ethers.getContractAt("PublicRound", config.publicRound);
  await (await publicRound.setRoundTimestamps(config.publicRoundStartTimestamp, config.publicRoundEndTimestamp)).wait();
  console.log("publicRound timestamps set");

  await (await publicRound.setDcrXCAL(addresses, amounts)).wait();
  console.log("dcr XCAL set");

  // transfer ownership to the multisig
  await (await publicRound.transferOwnership(config.multisig)).wait();
  console.log("publicRound ownership transfered to the multisig");

  console.log("All done.");
});
