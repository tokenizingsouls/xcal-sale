// npx hardhat test test/DiscountedRound_test.js

const { expect } = require("chai");
const helpers = require("@nomicfoundation/hardhat-network-helpers");

describe("DiscountedRound", async () => {

  let mDAI;
  let mFRAX;
  let mUSDC;
  let mUSDT;

  let sbt;
  let dr;

  let owner, alice, bob, carol;

  // Increase timestamp by amount determined by `offset`
  const jump = async offset => {
    await network.provider.request({
      method: "evm_increaseTime",
      params: [offset],
    });
  };

  /**
   * Everything in this block is runs once, before all tests.
   */
  before(async () => {

    [owner, alice, bob, carol] = await ethers.getSigners();

    const MockDAI = await ethers.getContractFactory("MockDAI");
    const MockFRAX = await ethers.getContractFactory("MockFRAX");
    const MockUSDC = await ethers.getContractFactory("MockUSDC");
    const MockUSDT = await ethers.getContractFactory("MockUSDT");
    const MockV3Aggregator = await ethers.getContractFactory("MockV3Aggregator");
    const SBT = await ethers.getContractFactory("SBT");
    const DiscountedRound = await ethers.getContractFactory("DiscountedRound");

    mDAI = await MockUSDC.deploy();
    mFRAX = await MockUSDC.deploy();
    mUSDC = await MockUSDC.deploy();
    mUSDT = await MockUSDC.deploy();
    mAgg = await MockV3Aggregator.deploy(8, 1000e8); // (decimals, initial answer)
    sbt = await SBT.deploy("uri.json");

    dr = await DiscountedRound.deploy(
      ethers.utils.parseUnits("4500000", "ether"),
      mDAI.address,
      mFRAX.address,
      mUSDC.address,
      mUSDT.address,
      sbt.address,
      mAgg.address,
    );

    await sbt.setRoundContractAddress(dr.address);

    await helpers.setBalance(alice.address, ethers.utils.parseUnits("10000", "ether"));
    await helpers.setBalance(bob.address, ethers.utils.parseUnits("10000", "ether"));

  });

  it("has default values", async function () {
    expect(await mUSDC.totalSupply()).to.equal(0);
    expect(await mUSDC.decimals()).to.equal(6);

    expect(await sbt.totalSupply()).to.equal(0);
    expect(await sbt.name()).to.equal("3xcalibur Discounted Round");
    expect(await sbt.symbol()).to.equal("XCAL-SBT");
    expect(await sbt.roundContract()).to.equal(dr.address);

    expect(await dr.roundStartTime()).to.equal(0);
    expect(await dr.roundEndTime()).to.equal(0);
    expect(await dr.tokenPrice()).to.equal(0.5e6);
    expect(await dr.walletTokenLimit()).to.equal(ethers.utils.parseUnits("73800", "ether"));
    expect(await dr.totalTokenLimit()).to.equal(ethers.utils.parseUnits("4500000", "ether"));
    expect(await dr.totalTokens()).to.equal(0);
    expect(await dr.withdrawalsEnabled()).to.equal(false);

    expect(await ethers.provider.getBalance(dr.address)).to.equal(0);
    expect(await alice.getBalance()).to.equal(ethers.utils.parseUnits("10000", "ether"));
    expect(await bob.getBalance()).to.equal(ethers.utils.parseUnits("10000", "ether"));
    expect(await carol.getBalance()).to.equal(ethers.utils.parseUnits("10000", "ether"));
  });

  it("owner can set values", async () => {

    await sbt.setRoundContractAddress(alice.address);
    expect(await sbt.roundContract()).to.equal(alice.address);
    await sbt.setRoundContractAddress(dr.address);
    expect(await sbt.roundContract()).to.equal(dr.address);

    await dr.setWalletTokenLimit(100);
    expect(await dr.walletTokenLimit()).to.equal(100);
    await dr.setWalletTokenLimit(ethers.utils.parseUnits("73800", "ether"));
    expect(await dr.walletTokenLimit()).to.equal(ethers.utils.parseUnits("73800", "ether"));

    await dr.setTotalTokenLimit(500);
    expect(await dr.totalTokenLimit()).to.equal(500);
    await dr.setTotalTokenLimit(ethers.utils.parseUnits("9000000", "ether"));
    expect(await dr.totalTokenLimit()).to.equal(ethers.utils.parseUnits("9000000", "ether"));

    expect(await dr.withdrawalsEnabled()).to.equal(false);
    await dr.setWithdrawalStatus(true);
    expect(await dr.withdrawalsEnabled()).to.equal(true);
    await dr.setWithdrawalStatus(false);
    expect(await dr.withdrawalsEnabled()).to.equal(false);
  });

  it("buyers can purchase/mint with mUSDC", async () => {
    // gives alice $100,000 worth of mUSDC
    await mUSDC.mint(alice.address, 100000e6);
    expect(await mUSDC.balanceOf(alice.address)).to.equal(100000e6);

    // approves mUSDC for spend
    await mUSDC.connect(alice).approve(dr.address, 100000e6);

    // can't purchase when round not live
    await expect(dr.connect(alice).buyWithStable(20000e6, mUSDC.address)).to.be.revertedWith("Round not live");

    // sets round timestamps for now & 3 days from now
    const blockNumBefore = await ethers.provider.getBlockNumber();
    const blockBefore = await ethers.provider.getBlock(blockNumBefore);
    const currentTimeStamp = blockBefore.timestamp;
    await dr.setRoundTimestamps(currentTimeStamp, currentTimeStamp + 3 * 24 * 60 * 60);

    // purchases XCAL tokens
    await dr.connect(alice).buyWithStable(20000e6, mUSDC.address);

    expect(await mUSDC.balanceOf(alice.address)).to.equal(80000e6);
    expect(await mUSDC.balanceOf(dr.address)).to.equal(20000e6);

    expect(await sbt.totalSupply()).to.equal(1);
    expect(await sbt.balanceOf(alice.address)).to.equal(1);
    expect(await sbt.ownerOf(1)).to.equal(alice.address);
    expect(await sbt.tokenURI(1)).to.equal("uri.json");

    // XCAL tokens owed view restriction
    await expect(dr.connect(bob).viewUserTokens(alice.address)).to.be.revertedWith(
      "msg.sender must be '_user' OR contract owner",
    );

    // checks number of XCAL tokens owed
    expect(await dr.connect(alice).viewUserTokens(alice.address)).to.equal(ethers.utils.parseUnits("40000", "ether"));
    expect(await dr.totalTokens()).to.equal(ethers.utils.parseUnits("40000", "ether"));
  });

  it("cannot exceed tokens per wallet limit", async () => {
    // checks XCAL limit per wallet cannot be exceeded
    await expect(dr.connect(alice).buyWithStable(16900.5e6, mUSDC.address)).to.be.revertedWith(
      "Purchasing that many would exceed wallet token limit",
    );
  });

  it("buying more tokens from the same wallet does NOT mint a new SBT", async () => {
    expect(await sbt.totalSupply()).to.equal(1);
    expect(await sbt.balanceOf(alice.address)).to.equal(1);

    // buys more tokens
    await dr.connect(alice).buyWithStable(16900e6, mUSDC.address);
    expect(await mUSDC.balanceOf(alice.address)).to.equal(63100e6);
    expect(await mUSDC.balanceOf(dr.address)).to.equal(36900e6);

    // number of SBTs should remain 1
    expect(await sbt.totalSupply()).to.equal(1);
    expect(await sbt.balanceOf(alice.address)).to.equal(1);

    // checks number of XCAL tokens owed has increased
    expect(await dr.viewUserTokens(alice.address)).to.equal(ethers.utils.parseUnits("73800", "ether"));
  });

  it("SBTs are non transferable", async () => {
    // checks transfer functions of SBT do nothing
    await expect(sbt.connect(alice).transferFrom(alice.address, bob.address, 1)).to.be.revertedWith(
      "Tokens are soul-bound and cannot be transferred",
    );

    expect(await sbt.ownerOf(1)).to.equal(alice.address);
    expect(await sbt.balanceOf(alice.address)).to.equal(1);
    expect(await sbt.balanceOf(bob.address)).to.equal(0);
  });

  it("totalTokenLimit cannot be exceeded", async () => {
    expect(await dr.totalTokenLimit()).to.equal(ethers.utils.parseUnits("9000000", "ether")); // 9 million
    await dr.setTotalTokenLimit(ethers.utils.parseUnits("73800", "ether")); // therefore limit reached
    expect(await dr.totalTokenLimit()).to.equal(ethers.utils.parseUnits("73800", "ether"));

    // gives bob.address $100,000 worth of mUSDC
    await mUSDC.mint(bob.address, 100000e6);
    expect(await mUSDC.balanceOf(bob.address)).to.equal(100000e6);

    // approves mUSDC for spend
    await mUSDC.connect(bob).approve(dr.address, 100000e6);

    // should not be able to purchase even 1 more XCAL token
    await expect(dr.connect(bob).buyWithStable(0.5e6, mUSDC.address)).to.be.revertedWith(
      "Purchasing that many would exceed total token limit",
    );

    // sets totalTokenLimit back to original value
    await dr.setTotalTokenLimit(ethers.utils.parseUnits("6000000", "ether")); // 6 million
    expect(await dr.totalTokenLimit()).to.equal(ethers.utils.parseUnits("6000000", "ether")); // 6 million
  });

  it("buyers can mint with Ether", async () => {
    expect(await sbt.totalSupply()).to.equal(1);

    // msg.value cannot be zero
    await expect(dr.connect(bob).buyWithEth()).to.be.revertedWith("invalid amount");

    expect(await ethers.provider.getBalance(dr.address)).to.equal(0);
    await dr.connect(bob).buyWithEth({ value: ethers.utils.parseEther("1") });
    expect(await ethers.provider.getBalance(dr.address)).to.equal(ethers.utils.parseUnits("1", "ether"));

    expect(await dr.viewUserTokens(bob.address)).to.equal(ethers.utils.parseUnits("2000", "ether"));

    expect(await sbt.totalSupply()).to.equal(2);
    expect(await sbt.ownerOf(2)).to.equal(bob.address);
  });

  it("owner can withdraw USDC", async () => {
    expect(await mUSDC.balanceOf(alice.address)).to.equal(63100e6);
    expect(await mUSDC.balanceOf(dr.address)).to.equal(36900e6);

    // only owner can call
    await expect(dr.connect(bob).withdrawERC20(mUSDC.address, alice.address, 36900e6)).to.be.revertedWith(
      "Ownable: caller is not the owner",
    );

    await dr.withdrawERC20(mUSDC.address, owner.address, 36900e6);

    expect(await mUSDC.balanceOf(owner.address)).to.equal(36900e6);
    expect(await mUSDC.balanceOf(dr.address)).to.equal(0);
  });

  it("owner can withdraw Ether", async () => {
    expect(await ethers.provider.getBalance(dr.address)).to.equal(ethers.utils.parseUnits("1", "ether"));

    // only owner can call
    await expect(
      dr.connect(bob).withdrawEther(owner.address, ethers.utils.parseUnits("1", "ether")),
    ).to.be.revertedWith("Ownable: caller is not the owner");

    var ownerEtherBalance = await owner.getBalance();

    expect(await ethers.provider.getBalance(dr.address)).to.equal(ethers.utils.parseUnits("1", "ether"));
    await dr.withdrawEther(carol.address, ethers.utils.parseUnits("1", "ether"));
    expect(await ethers.provider.getBalance(dr.address)).to.equal(0);

    expect(await carol.getBalance()).to.equal(ethers.utils.parseUnits("10001", "ether"));
  });

  it("buyers can deposit Ether via receive function", async () => {
    expect(await dr.viewUserTokens(carol.address)).to.equal(0);

    const transactionHash = await carol.sendTransaction({
      to: dr.address,
      value: ethers.utils.parseEther("1.0"), // Sends exactly 1.0 ether
    });

    expect(await dr.viewUserTokens(carol.address)).to.equal(ethers.utils.parseUnits("2000", "ether"));

    expect(await sbt.totalSupply()).to.equal(3);
    expect(await sbt.ownerOf(3)).to.equal(carol.address);
  });

  it("depositors can withdraw Ether if product does not launch", async () => {
    // withdrawals must be enabled
    await expect(dr.connect(bob).depositorEtherWithdrawal(bob.address)).to.be.revertedWith(
      "Still within product launch window",
    );

    await dr.setWithdrawalStatus(true);
    expect(await dr.withdrawalsEnabled()).to.equal(true);

    await dr.connect(bob).depositorEtherWithdrawal(bob.address);
  });

  it("depositors can withdraw USDC if product does not launch", async () => {
    // owner sends USDC back to contract to simulate it never being withdrawn
    expect(await mUSDC.balanceOf(owner.address)).to.equal(36900e6);
    await mUSDC.transfer(dr.address, 36900e6);
    expect(await mUSDC.balanceOf(dr.address)).to.equal(36900e6);
    expect(await mUSDC.balanceOf(owner.address)).to.equal(0);

    await dr.setWithdrawalStatus(false);

    // withdrawals must be enabled
    await expect(dr.connect(alice).depositorStableWithdrawal(mUSDC.address, alice.address)).to.be.revertedWith(
      "Still within product launch window",
    );

    await dr.setWithdrawalStatus(true);

    expect(await mUSDC.balanceOf(dr.address)).to.equal(36900e6);
    expect(await mUSDC.balanceOf(alice.address)).to.equal(63100e6);
    await dr.connect(alice).depositorStableWithdrawal(mUSDC.address, alice.address);
    expect(await mUSDC.balanceOf(dr.address)).to.equal(0);
    expect(await mUSDC.balanceOf(alice.address)).to.equal(100000e6);
  });

  it("can purchase with DAI", async () => {
    // gives alice $100,000 worth of mUSDC
    await mDAI.mint(carol.address, ethers.utils.parseUnits("100000", "ether")); // $100,000
    expect(await mDAI.balanceOf(carol.address)).to.equal(ethers.utils.parseUnits("100000", "ether"));

    // approves mUSDC for spend
    await mDAI.connect(carol).approve(dr.address, ethers.utils.parseUnits("100000", "ether"));

    expect(await dr.totalTokens()).to.equal(ethers.utils.parseUnits("77800", "ether"));
    expect(await dr.connect(carol).viewUserTokens(carol.address)).to.equal(ethers.utils.parseUnits("2000", "ether"));

    // purchases XCAL tokens
    await dr.connect(carol).buyWithStable(ethers.utils.parseUnits("20000", "ether"), mDAI.address);

    expect(await mDAI.balanceOf(carol.address)).to.equal(ethers.utils.parseUnits("80000", "ether"));
    expect(await mDAI.balanceOf(dr.address)).to.equal(ethers.utils.parseUnits("20000", "ether"));

    expect(await dr.viewUserDeposits(carol.address, 1)).to.equal(ethers.utils.parseUnits("20000", "ether"));

    expect(await dr.totalTokens()).to.equal(ethers.utils.parseUnits("117800", "ether"));

    // checks number of XCAL tokens owed
    expect(await dr.connect(carol).viewUserTokens(carol.address)).to.equal(ethers.utils.parseUnits("42000", "ether"));
  });

  it("remainingEthDeposit", async () => {
    expect(await dr.remainingEthDeposit(carol.address)).equal(ethers.utils.parseUnits("15.9", "ether"));
  });
});
