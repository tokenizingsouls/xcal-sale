import { task } from "hardhat/config";
import { getOrCreateConfigFile } from "./utils";

task("configure-sbt", "Configures the SBT contract").setAction(async (_, { network, ethers }) => {
  const config = getOrCreateConfigFile(network.name);

  if (!config.sbt) throw "No sbt address in network's config file";
  if (!config.publicRound) throw "No publicRound address in network's config file";

  const [deployer] = await ethers.getSigners();
  console.log("Deployer: ", deployer.address);

  const sbt = await ethers.getContractAt("SBT", config.sbt);
  await (await sbt.setRoundContractAddress(config.publicRound)).wait();
  console.log("SBT roundContract configured");

  // transfer ownership to the multisig
  await (await sbt.transferOwnership(config.multisig)).wait();
  console.log("sbt ownership transfered to the multisig");

  console.log("All done.");
});
