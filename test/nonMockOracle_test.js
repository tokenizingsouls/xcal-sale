// npx hardhat test test/nonMockOracle_test.js --network hardhat

const { expect } = require("chai");

describe("Public non mock oracle", async () => {
  let mDAI;
  let mFRAX;
  let mUSDC;
  let mUSDT;

  let sbt;
  let dr;

  let deployer;

  let provider = ethers.getDefaultProvider();

  before(async () => {
    console.log();

    [deployer] = await ethers.getSigners();

    const MockDAI = await ethers.getContractFactory("MockDAI");
    const MockFRAX = await ethers.getContractFactory("MockFRAX");
    const MockUSDC = await ethers.getContractFactory("MockUSDC");
    const MockUSDT = await ethers.getContractFactory("MockUSDT");

    const SBT = await ethers.getContractFactory("SBT");
    const DiscountedRound = await ethers.getContractFactory("DiscountedRound");

    sbt = await SBT.deploy("uri.json");

    dr = await DiscountedRound.deploy(
      ethers.utils.parseUnits("4500000", "ether"),
      "0x8A753747A1Fa494EC906cE90E9f37563A8AF630e",
      "0x8A753747A1Fa494EC906cE90E9f37563A8AF630e",
      "0x8A753747A1Fa494EC906cE90E9f37563A8AF630e",
      "0x8A753747A1Fa494EC906cE90E9f37563A8AF630e",
      sbt.address,
      "0x5f4eC3Df9cbd43714FE2740f5E3616155c5b8419", // Chainlink ETH/USD price feed for Ethereum main net
    );

    await sbt.setRoundContractAddress(dr.address);
    var roundAddress = await sbt.roundContract();
  });

  it("has default values", async function () {
    expect(await sbt.totalSupply()).to.equal(0);
    expect(await sbt.name()).to.equal("3xcalibur Discounted Round");
    expect(await sbt.symbol()).to.equal("XCAL-SBT");
    expect(await sbt.uriString()).to.equal("uri.json");
    expect(await sbt.roundContract()).to.equal(dr.address);

    expect(await dr.roundStartTime()).to.equal(0);
    expect(await dr.roundEndTime()).to.equal(0);
    expect(await dr.tokenPrice()).to.equal(0.5e6);
    expect(await dr.walletTokenLimit()).to.equal(ethers.utils.parseUnits("73800", "ether"));
    expect(await dr.totalTokenLimit()).to.equal(ethers.utils.parseUnits("4500000", "ether"));
    expect(await dr.totalTokens()).to.equal(0);
    expect(await dr.withdrawalsEnabled()).to.equal(false);

    expect(await provider.getBalance(dr.address)).to.equal(0);
  });

  it("buyers can mint with Ether", async () => {
    // sets round live
    await dr.connect(deployer).setRoundTimestamps(1, 2661116411); // @dev: randomly gets set as 0, 0 sometimes for unknown reason

    expect(await dr.roundStartTime()).to.equal(1);
    expect(await dr.roundEndTime()).to.equal(2661116411);

    expect(await sbt.totalSupply()).to.equal(0);

    // msg.value cannot be zero
    await expect(dr.buyWithEth()).to.be.revertedWith("invalid amount");

    var ethPrice = await dr.getLatestPrice();

    var expectedXCAL = (ethPrice * 0.001e18) / 0.5e8;

    expect(await ethers.provider.getBalance(dr.address)).to.equal(0);
    await dr.buyWithEth({ value: ethers.utils.parseEther("0.001") });
    expect(await ethers.provider.getBalance(dr.address)).to.equal(ethers.utils.parseUnits("0.001", "ether"));

    expect(await dr.viewUserTokens(deployer.address)).to.equal(ethers.utils.parseUnits(expectedXCAL.toString(), "wei"));

    expect(await sbt.totalSupply()).to.equal(1);
    expect(await sbt.ownerOf(1)).to.equal(deployer.address);
  });

  it("buyers can deposit Ether via receive function", async () => {
    expect(await dr.viewUserTokens(deployer.address)).to.equal(ethers.utils.parseUnits("3933736427560000000", "wei"));

    const transactionHash = await deployer.sendTransaction({
      to: dr.address,
      value: ethers.utils.parseEther("0.001"),
    });

    expect(await ethers.provider.getBalance(dr.address)).to.equal(ethers.utils.parseUnits("0.002", "ether"));

    expect(await dr.viewUserTokens(deployer.address)).to.equal(
      ethers.utils.parseUnits((3933736427560000000 * 2).toString(), "wei"),
    );

    expect(await sbt.totalSupply()).to.equal(1);
  });

  it("remainingEthDeposit", async () => {
    var ethPrice = await dr.getLatestPrice();

    var currentTokens = await dr.viewUserTokens(deployer.address);
    var tokensRemaining = (await dr.walletTokenLimit()) - currentTokens;
    var dollarsRemaining = Math.floor(tokensRemaining / 2); // 18 token decimal
    var ethRemaining = Math.floor((dollarsRemaining * 10 ** 8) / ethPrice);

    expect(await dr.remainingEthDeposit(deployer.address)).to.be.at.most(
      ethers.utils.parseUnits((ethRemaining * 1.0000000000000001).toString(), "wei"),
    );
    expect(await dr.remainingEthDeposit(deployer.address)).to.be.at.least(
      ethers.utils.parseUnits((ethRemaining * 0.999999999999999).toString(), "wei"),
    );
  });
});
