import { task } from "hardhat/config";
import { getOrCreateConfigFile, setNetworkConfig } from "./utils";

task("deploy-mockStablecoins", "Deploys the Mock Stablecoins contracts").setAction(
  async (_, { network, ethers, run }) => {
    const config = getOrCreateConfigFile(network.name);

    const [deployer] = await ethers.getSigners();
    console.log("Deployer: ", deployer.address);

    const [MockDAI, MockFRAX, MockUSDC, MockUSDT] = await Promise.all([
      ethers.getContractFactory("MockDAI"),
      ethers.getContractFactory("MockFRAX"),
      ethers.getContractFactory("MockUSDC"),
      ethers.getContractFactory("MockUSDT"),
    ]);

    const mockDAI = await MockDAI.deploy();
    console.log("mockDAI:", mockDAI.address);
    await mockDAI.deployed();
    const mockFRAX = await MockFRAX.deploy();
    console.log("mockFRAX:", mockDAI.address);
    await mockFRAX.deployed();
    const mockUSDC = await MockUSDC.deploy();
    await mockUSDC.deployed();
    const mockUSDT = await MockUSDT.deploy();
    await mockUSDT.deployed();

    config.DAI = mockDAI.address;
    config.FRAX = mockFRAX.address;
    config.USDC = mockUSDC.address;
    config.USDT = mockUSDT.address;
    setNetworkConfig(network.name, config);

    console.log("mDAI deployed at: ", mockDAI.address);
    console.log("mFRAX deployed at: ", mockFRAX.address);
    console.log("mUSDC deployed at: ", mockUSDC.address);
    console.log("mUSDT deployed at: ", mockUSDT.address);

    if (network.name != "hardhat") {
      // etherscan contracts verification
      console.log("Verifying DAI");
      await run("verify:verify", {
        address: mockDAI.address,
        constructorArguments: [],
        contract: "contracts/mocks/mDAI.sol:MockDAI",
      });

      console.log("Verifying FRAX");
      await run("verify:verify", {
        address: mockFRAX.address,
        constructorArguments: [],
        contract: "contracts/mocks/mFRAX.sol:MockFRAX",
      });

      console.log("Verifying USDC");
      await run("verify:verify", {
        address: mockUSDC.address,
        constructorArguments: [],
        contract: "contracts/mocks/mUSDC.sol:MockUSDC",
      });

      console.log("Verifying USDC");
      await run("verify:verify", {
        address: mockUSDT.address,
        constructorArguments: [],
        contract: "contracts/mocks/mUSDT.sol:MockUSDT",
      });
    }

    console.log("All done.");
  },
);
