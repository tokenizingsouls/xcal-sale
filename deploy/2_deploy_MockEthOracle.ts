import { task } from "hardhat/config";
import { getOrCreateConfigFile, setNetworkConfig } from "./utils";

task("deploy-mockEthOracle", "Deploys a Mock ETH Oracle contract").setAction(async (_, { network, ethers }) => {
  const config = getOrCreateConfigFile(network.name);

  const [deployer] = await ethers.getSigners();
  console.log("Deployer: ", deployer.address);

  const Oracle = await ethers.getContractFactory("MockV3Aggregator");
  const oracle = await Oracle.deploy(8, 1800e8);
  console.log("ETH oracle deployed at: ", oracle.address);

  config.ethOracle = oracle.address;
  setNetworkConfig(network.name, config);

  console.log("All done.");
});
