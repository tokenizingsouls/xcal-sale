import { task } from "hardhat/config";
import { getOrCreateConfigFile, setNetworkConfig } from "./utils";

task("deploy-sbt", "Deploys the SBT contract").setAction(async (_, { network, ethers, run }) => {
  const config = getOrCreateConfigFile(network.name);

  if (!config.sbtMetadataUri) throw "No sbtMetadataUri field in network's config file";

  const [deployer] = await ethers.getSigners();
  console.log("Deployer: ", deployer.address);

  const SBT = await ethers.getContractFactory("SBT");
  const sbt = await SBT.deploy(config.sbtMetadataUri);
  console.log("SBT deployed at: ", sbt.address);
  await sbt.deployed();

  config.sbt = sbt.address;
  setNetworkConfig(network.name, config);

  if (network.name != "hardhat") {
    console.log("Verifying SBT");
    await run("verify:verify", {
      address: config.sbt,
      constructorArguments: [config.sbtMetadataUri],
    });
  }

  console.log("All done.");
});
