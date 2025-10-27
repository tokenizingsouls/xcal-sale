import { task } from "hardhat/config";
import BigNumber from "bignumber.js";
import fs from "fs";
import path from "path";

import { getOrCreateConfigFile, setNetworkConfig } from "./utils";

const VESTING_CONTROLLER_ROLE = "0xc23e4cf9f9c5137c948ad4a95211794895d43271639a97b001bd23951d54c84a";
const DEFAULT_ADMIN_ROLE = "0x0000000000000000000000000000000000000000000000000000000000000000";

task("deploy-vesting", "Deploys the TokenVesting contract").setAction(async (_, { network, ethers, run }) => {
  const config = getOrCreateConfigFile(network.name);

  if (!config.XCAL) throw "No XCAL field in network's config file";
  if (!config.multisig) throw "No multisig field in network's config file";

  const [deployer] = await ethers.getSigners();
  console.log("Deployer: ", deployer.address);

  const TokenVesting = await ethers.getContractFactory("TokenVesting");
  const tokenVesting = await TokenVesting.deploy(config.XCAL);
  console.log("TokenVesting deployed at: ", tokenVesting.address);
  await tokenVesting.deployed();

  // allow the deployer to create vesting schedules
  await (await tokenVesting.grantRole(VESTING_CONTROLLER_ROLE, deployer.address)).wait();

  config.tokenVesting = tokenVesting.address;
  setNetworkConfig(network.name, config);

  if (network.name != "hardhat") {
    console.log("Verifying TokenVesting");
    await run("verify:verify", {
      address: config.tokenVesting,
      constructorArguments: [config.XCAL],
    });
  }

  console.log("All done.");
});

task("create-vesting-schedules", "Creates team vesting schedules").setAction(async (_, { network, ethers, run }) => {
  const config = getOrCreateConfigFile(network.name);

  if (!config.tokenVesting) throw "No tokenVesting field in network's config file";
  if (!config.multisig) throw "No multisig field in network's config file";
  if (!config.vestingStart) throw "No vestinStart field in network's config file";

  const tokenVesting = await ethers.getContractAt("TokenVesting", config.tokenVesting);
  const XCAL = await ethers.getContractAt("XCAL", config.XCAL);

  const totalVestingAmount = new BigNumber(5670000).times(1e18).toFixed(0);
  await (await XCAL.approve(config.tokenVesting, totalVestingAmount)).wait();

  const vestingDuration = 3600 * 24 * 365 * 3.69;
  const cliffDuration = 0;
  const configFilePath = path.join(__dirname, "config", "vesting.json");
  const { amounts } = JSON.parse(fs.readFileSync(configFilePath).toString());
  for (let vesting of amounts) {
    const { address, total } = vesting;
    console.log(
      address,
      total,
      " start:",
      new Date(+config.vestingStart * 1000).toISOString(),
      " end:",
      new Date((+config.vestingStart + vestingDuration) * 1000).toISOString(),
    );

    const vestAmount = new BigNumber(total).times(1e18).toFixed(0);
    await tokenVesting.vestTokens(address, vestAmount, config.vestingStart, cliffDuration, vestingDuration);
  }
  console.log("All done.");
});

task("transfer-roles", "Transfer roles to the multisig").setAction(async (_, { network, ethers, run }) => {
  const config = getOrCreateConfigFile(network.name);

  if (!config.tokenVesting) throw "No tokenVesting field in network's config file";
  if (!config.multisig) throw "No multisig field in network's config file";

  const [deployer] = await ethers.getSigners();
  console.log("Deployer: ", deployer.address);
  const tokenVesting = await ethers.getContractAt("TokenVesting", config.tokenVesting);

  console.log("Transferring roles to the multisig...");
  await tokenVesting.grantRole(VESTING_CONTROLLER_ROLE, config.multisig);
  await tokenVesting.grantRole(DEFAULT_ADMIN_ROLE, config.multisig);

  await tokenVesting.revokeRole(VESTING_CONTROLLER_ROLE, deployer.address);
  await tokenVesting.revokeRole(DEFAULT_ADMIN_ROLE, deployer.address);

  console.log("All done.");
});
