// npx hardhat test test/PublicRound_test.js

const { expect } = require("chai");
const helpers = require("@nomicfoundation/hardhat-network-helpers");

describe("PublicRound", async () => {

  let mDAI;
  let mFRAX;
  let mUSDC;
  let mUSDT;

  let sbt;
  let pr;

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
    const PublicRound = await ethers.getContractFactory("PublicRound");

    mDAI = await MockUSDC.deploy();
    mFRAX = await MockUSDC.deploy();
    mUSDC = await MockUSDC.deploy();
    mUSDT = await MockUSDC.deploy();
    mAgg = await MockV3Aggregator.deploy(8, 369e8); // (decimals, initial answer)
    sbt = await SBT.deploy("uri.json");

    pr = await PublicRound.deploy(
      ethers.utils.parseUnits("4500000", "ether"),
      mDAI.address,
      mFRAX.address,
      mUSDC.address,
      mUSDT.address,
      sbt.address,
      mAgg.address,
    );

    await sbt.setRoundContractAddress(pr.address);

    await helpers.setBalance(alice.address, ethers.utils.parseUnits("10000", "ether"));
    await helpers.setBalance(bob.address, ethers.utils.parseUnits("10000", "ether"));
    await helpers.setBalance(carol.address, ethers.utils.parseUnits("10000", "ether"));
    
  });

  it("has default values", async function () {
    expect(await mUSDC.totalSupply()).to.equal(0);
    expect(await mUSDC.decimals()).to.equal(6);

    expect(await sbt.totalSupply()).to.equal(0);
    expect(await sbt.name()).to.equal("3xcalibur Discounted Round");
    expect(await sbt.symbol()).to.equal("XCAL-SBT");
    expect(await sbt.roundContract()).to.equal(pr.address);

    expect(await pr.roundStartTime()).to.equal(0);
    expect(await pr.roundEndTime()).to.equal(0);
    expect(await pr.tokenPrice()).to.equal(0.369e6);
    expect(await pr.walletTokenLimit()).to.equal(ethers.utils.parseUnits("56910569105691056910569", "wei"));
    expect(await pr.totalTokenLimit()).to.equal(ethers.utils.parseUnits("4500000", "ether"));
    expect(await pr.totalTokens()).to.equal(0);
    expect(await pr.withdrawalsEnabled()).to.equal(false);

    expect(await ethers.provider.getBalance(pr.address)).to.equal(0);
    expect(await alice.getBalance()).to.equal(ethers.utils.parseUnits("10000", "ether"));
    expect(await bob.getBalance()).to.equal(ethers.utils.parseUnits("10000", "ether"));
    expect(await carol.getBalance()).to.equal(ethers.utils.parseUnits("10000", "ether"));
  });

  it("owner can set values", async () => {

    await sbt.setRoundContractAddress(alice.address);
    expect(await sbt.roundContract()).to.equal(alice.address);
    await sbt.setRoundContractAddress(pr.address);
    expect(await sbt.roundContract()).to.equal(pr.address);

    await pr.setWalletTokenLimit(100);
    expect(await pr.walletTokenLimit()).to.equal(100);
    await pr.setWalletTokenLimit(ethers.utils.parseUnits("56910.5691056911", "ether"));
    expect(await pr.walletTokenLimit()).to.equal(ethers.utils.parseUnits("56910.5691056911", "ether"));

    await pr.setTotalTokenLimit(500);
    expect(await pr.totalTokenLimit()).to.equal(500);
    await pr.setTotalTokenLimit(ethers.utils.parseUnits("9000000", "ether"));
    expect(await pr.totalTokenLimit()).to.equal(ethers.utils.parseUnits("9000000", "ether"));

    expect(await pr.withdrawalsEnabled()).to.equal(false);
    await pr.setWithdrawalStatus(true);
    expect(await pr.withdrawalsEnabled()).to.equal(true);
    await pr.setWithdrawalStatus(false);
    expect(await pr.withdrawalsEnabled()).to.equal(false);
  });

  it("buyers can purchase/mint with mUSDC", async () => {
    // gives alice $100,000 worth of mUSDC
    await mUSDC.mint(alice.address, 100000e6);
    expect(await mUSDC.balanceOf(alice.address)).to.equal(100000e6);

    // approves mUSDC for spend
    await mUSDC.connect(alice).approve(pr.address, 100000e6);

    // can't purchase when round not live
    await expect(pr.connect(alice).buyWithStable(20000e6, mUSDC.address)).to.be.revertedWith("Round not live");

    // sets round timestamps for now & 3 days from now
    const blockNumBefore = await ethers.provider.getBlockNumber();
    const blockBefore = await ethers.provider.getBlock(blockNumBefore);
    const currentTimeStamp = blockBefore.timestamp;
    await pr.setRoundTimestamps(currentTimeStamp, currentTimeStamp + 3 * 24 * 60 * 60);

    // purchases XCAL tokens
    await pr.connect(alice).buyWithStable(3690e6, mUSDC.address);

    expect(await mUSDC.balanceOf(alice.address)).to.equal(96310e6);
    expect(await mUSDC.balanceOf(pr.address)).to.equal(3690e6);

    expect(await sbt.totalSupply()).to.equal(1);
    expect(await sbt.balanceOf(alice.address)).to.equal(1);
    expect(await sbt.ownerOf(1)).to.equal(alice.address);
    expect(await sbt.tokenURI(1)).to.equal("uri.json");

    // checks number of XCAL tokens owed
    expect(await pr.connect(alice).viewUserXCAL(alice.address)).to.equal(ethers.utils.parseUnits("10000", "ether"));
    expect(await pr.totalTokens()).to.equal(ethers.utils.parseUnits("10000", "ether"));
  });

  it("cannot exceed tokens per wallet limit", async () => {
    // checks XCAL limit per wallet cannot be exceeded
    await expect(pr.connect(alice).buyWithStable(17310.5e6, mUSDC.address)).to.be.revertedWith(
      "Exceeds wallet token limit",
    );
  });

  it("buying more tokens from the same wallet does NOT mint a new SBT", async () => {
    expect(await sbt.totalSupply()).to.equal(1);
    expect(await sbt.balanceOf(alice.address)).to.equal(1);

    // buys more tokens
    await pr.connect(alice).buyWithStable(3690e6, mUSDC.address);
    expect(await mUSDC.balanceOf(alice.address)).to.equal(92620e6);
    expect(await mUSDC.balanceOf(pr.address)).to.equal(7380e6);

    // number of SBTs should remain 1
    expect(await sbt.totalSupply()).to.equal(1);
    expect(await sbt.balanceOf(alice.address)).to.equal(1);

    // checks number of XCAL tokens owed has increased
    expect(await pr.viewUserXCAL(alice.address)).to.equal(ethers.utils.parseUnits("20000", "ether"));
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
    expect(await pr.totalTokenLimit()).to.equal(ethers.utils.parseUnits("9000000", "ether")); // 9 million
    await pr.setTotalTokenLimit(ethers.utils.parseUnits("20000", "ether")); // therefore limit reached
    expect(await pr.totalTokenLimit()).to.equal(ethers.utils.parseUnits("20000", "ether"));

    // gives bob.address $100,000 worth of mUSDC
    await mUSDC.mint(bob.address, 100000e6);
    expect(await mUSDC.balanceOf(bob.address)).to.equal(100000e6);

    // approves mUSDC for spend
    await mUSDC.connect(bob).approve(pr.address, 100000e6);

    // should not be able to purchase even 1 more XCAL token
    await expect(pr.connect(bob).buyWithStable(0.369e6, mUSDC.address)).to.be.revertedWith(
      "Exceeds total token limit",
    );

    // sets totalTokenLimit back to original value
    await pr.setTotalTokenLimit(ethers.utils.parseUnits("6000000", "ether")); // 6 million
    expect(await pr.totalTokenLimit()).to.equal(ethers.utils.parseUnits("6000000", "ether")); // 6 million
  });

  it("buyers can mint with Ether", async () => {
    expect(await sbt.totalSupply()).to.equal(1);

    // msg.value cannot be zero
    await expect(pr.connect(bob).buyWithEth()).to.be.revertedWith("invalid amount");

    expect(await ethers.provider.getBalance(pr.address)).to.equal(0);
    await pr.connect(bob).buyWithEth({ value: ethers.utils.parseEther("1") });
    expect(await ethers.provider.getBalance(pr.address)).to.equal(ethers.utils.parseUnits("1", "ether"));

    expect(await pr.viewUserXCAL(bob.address)).to.equal(ethers.utils.parseUnits("1000", "ether"));

    expect(await sbt.totalSupply()).to.equal(2);
    expect(await sbt.ownerOf(2)).to.equal(bob.address);
  });

  it("owner can withdraw USDC", async () => {
    
    expect(await mUSDC.balanceOf(alice.address)).to.equal(92620e6);
    expect(await mUSDC.balanceOf(pr.address)).to.equal(7380e6);

    // only owner can call
    await expect(pr.connect(bob).withdrawERC20(mUSDC.address, alice.address, 7380e6)).to.be.revertedWith(
      "Ownable: caller is not the owner",
    );

    await pr.withdrawERC20(mUSDC.address, owner.address, 7380e6);

    expect(await mUSDC.balanceOf(owner.address)).to.equal(7380e6);
    expect(await mUSDC.balanceOf(pr.address)).to.equal(0);
  });

  it("owner can withdraw Ether", async () => {
    expect(await ethers.provider.getBalance(pr.address)).to.equal(ethers.utils.parseUnits("1", "ether"));

    // only owner can call
    await expect(
      pr.connect(bob).withdrawEther(owner.address, ethers.utils.parseUnits("1", "ether")),
    ).to.be.revertedWith("Ownable: caller is not the owner");

    var ownerEtherBalance = await owner.getBalance();

    expect(await ethers.provider.getBalance(pr.address)).to.equal(ethers.utils.parseUnits("1", "ether"));
    await pr.withdrawEther(carol.address, ethers.utils.parseUnits("1", "ether"));
    expect(await ethers.provider.getBalance(pr.address)).to.equal(0);

    expect(await carol.getBalance()).to.equal(ethers.utils.parseUnits("10001", "ether"));
  });

  it("buyers can deposit Ether via receive function", async () => {
    expect(await pr.viewUserXCAL(carol.address)).to.equal(0);

    const transactionHash = await carol.sendTransaction({
      to: pr.address,
      value: ethers.utils.parseEther("1.0"), // Sends exactly 1.0 ether
    });

    expect(await pr.viewUserXCAL(carol.address)).to.equal(ethers.utils.parseUnits("1000", "ether"));

    expect(await sbt.totalSupply()).to.equal(3);
    expect(await sbt.ownerOf(3)).to.equal(carol.address);
  });

  it("depositors can withdraw Ether if product does not launch", async () => {
    // withdrawals must be enabled
    await expect(pr.connect(bob).depositorEtherWithdrawal(bob.address)).to.be.revertedWith(
      "Still within product launch window",
    );

    await pr.setWithdrawalStatus(true);
    expect(await pr.withdrawalsEnabled()).to.equal(true);

    await pr.connect(bob).depositorEtherWithdrawal(bob.address);
  });

  it("depositors can withdraw USDC if product does not launch", async () => {
    // owner sends USDC back to contract to simulate it never being withdrawn
    expect(await mUSDC.balanceOf(owner.address)).to.equal(7380e6);
    await mUSDC.transfer(pr.address, 7380e6);
    expect(await mUSDC.balanceOf(pr.address)).to.equal(7380e6);
    expect(await mUSDC.balanceOf(owner.address)).to.equal(0);

    await pr.setWithdrawalStatus(false);

    // withdrawals must be enabled
    await expect(pr.connect(alice).depositorStableWithdrawal(mUSDC.address, alice.address)).to.be.revertedWith(
      "Still within product launch window",
    );

    await pr.setWithdrawalStatus(true);

    expect(await mUSDC.balanceOf(pr.address)).to.equal(7380e6);
    expect(await mUSDC.balanceOf(alice.address)).to.equal(92620e6);
    await pr.connect(alice).depositorStableWithdrawal(mUSDC.address, alice.address);
    expect(await mUSDC.balanceOf(pr.address)).to.equal(0);
    expect(await mUSDC.balanceOf(alice.address)).to.equal(100000e6);
  });

  it("can purchase with DAI", async () => {
    // gives alice $100,000 worth of mUSDC
    await mDAI.mint(carol.address, ethers.utils.parseUnits("100000", "ether")); // $100,000
    expect(await mDAI.balanceOf(carol.address)).to.equal(ethers.utils.parseUnits("100000", "ether"));

    // approves mUSDC for spend
    await mDAI.connect(carol).approve(pr.address, ethers.utils.parseUnits("100000", "ether"));

    expect(await pr.totalTokens()).to.equal(ethers.utils.parseUnits("22000", "ether"));
    expect(await pr.connect(carol).viewUserXCAL(carol.address)).to.equal(ethers.utils.parseUnits("1000", "ether"));

    // purchases XCAL tokens
    await pr.connect(carol).buyWithStable(ethers.utils.parseUnits("369", "ether"), mDAI.address);

    expect(await mDAI.balanceOf(carol.address)).to.equal(ethers.utils.parseUnits("99631", "ether"));
    expect(await mDAI.balanceOf(pr.address)).to.equal(ethers.utils.parseUnits("369", "ether"));

    expect(await pr.viewUserDeposits(carol.address, 1)).to.equal(ethers.utils.parseUnits("369", "ether"));

    expect(await pr.totalTokens()).to.equal(ethers.utils.parseUnits("23000", "ether"));

    // checks number of XCAL tokens owed
    expect(await pr.connect(carol).viewUserXCAL(carol.address)).to.equal(ethers.utils.parseUnits("2000", "ether"));
  });

  it("remainingEthDeposit", async () => {

    expect(await pr.connect(carol).viewUserXCAL(carol.address)).to.equal(ethers.utils.parseUnits("2000", "ether"));

    await pr.setWalletTokenLimit(ethers.utils.parseUnits("3000", "ether"));
    expect(await pr.walletTokenLimit()).equal(ethers.utils.parseUnits("3000", "ether")); // therefore 1000 more XCAL = 1 eth @ 369usd

    expect(await pr.remainingEthDeposit(carol.address)).equal(ethers.utils.parseUnits("1", "ether"));

  });
  
  it("can set DCR XCAL", async () => {

    await expect(pr.setDcrXCAL([carol.address, bob.address], [ethers.utils.parseUnits("500", "ether")])).to.be.revertedWith("Array sizes differ");

    await pr.setDcrXCAL([carol.address], [ethers.utils.parseUnits("500", "ether")]);

    expect(await pr.connect(carol).viewUserXCAL(carol.address)).to.equal(ethers.utils.parseUnits("2500", "ether"));
    expect(await pr.remainingEthDeposit(carol.address)).equal(ethers.utils.parseUnits("0.5", "ether"));

    // total tokens not changed
    expect(await pr.totalTokens()).to.equal(ethers.utils.parseUnits("23000", "ether"));

    // wallet limit
    await expect(pr.connect(carol).buyWithEth({ value: ethers.utils.parseEther("0.51") })).to.be.revertedWith("Exceeds wallet token limit");

    await pr.connect(carol).buyWithEth({ value: ethers.utils.parseEther("0.5") });

    expect(await pr.viewUserXCAL(carol.address)).to.equal(ethers.utils.parseUnits("3000", "ether"));
    expect(await pr.totalTokens()).to.equal(ethers.utils.parseUnits("23500", "ether"));

  });
  

});
