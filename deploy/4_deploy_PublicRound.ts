import { task } from "hardhat/config";
import { getOrCreateConfigFile, setNetworkConfig } from "./utils";

task("deploy-publicRound", "Deploys the Public Round contract").setAction(async (_, { network, ethers, run }) => {
  const config = getOrCreateConfigFile(network.name);

  if (!config.DAI) throw "No DAI address in network's config file";
  if (!config.FRAX) throw "No FRAX address in network's config file";
  if (!config.USDC) throw "No USDC address in network's config file";
  if (!config.USDT) throw "No USDT address in network's config file";
  if (!config.ethOracle) throw "No ethOracle address in network's config file";
  if (!config.totalTokenLimit) throw "No totalTokenLimit field in network's config file";

  const [deployer] = await ethers.getSigners();
  console.log("Deployer: ", deployer.address);

  const PublicRound = await ethers.getContractFactory("PublicRound");
  const publicRound = await PublicRound.deploy(
    ethers.utils.parseEther(config.totalTokenLimit.toString()),
    config.DAI,
    config.FRAX,
    config.USDC,
    config.USDT,
    config.sbt,
    config.ethOracle,
  );
  console.log("Public Round Contract deployed at: ", publicRound.address);
  await publicRound.deployed();

  config.publicRound = publicRound.address;
  setNetworkConfig(network.name, config);

  if (network.name != "hardhat") {
    console.log("Verifying publicRound");
    await run("verify:verify", {
      address: config.publicRound,
      constructorArguments: [
        ethers.utils.parseEther(config.totalTokenLimit.toString()),
        config.DAI,
        config.FRAX,
        config.USDC,
        config.USDT,
        config.sbt,
        config.ethOracle,
      ],
    });
  }

  console.log("All done.");
});
