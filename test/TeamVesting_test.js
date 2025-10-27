// npx hardhat test test/TeamVesting_test.js

const { expect } = require("chai");



describe("Team Vesting", async () => {


  let owner, alice, bob, carol;
  let xcal;
  let av;

  let aliceProof, carolProof;


  before(async () => {

    [owner, alice, bob, carol] = await ethers.getSigners();


    

    const MockXCAL = await ethers.getContractFactory("MockXCAL");
    const AirdropVesting = await ethers.getContractFactory("AirdropVesting");

    xcal = await MockXCAL.deploy();
    av = await AirdropVesting.deploy(xcal.address, 1000, 10000, rootHash);

  });


  it("has default values", async function () {

    expect(await av.xcal()).to.equal(xcal.address);
    expect(await av.airdropAmount()).to.equal(1000);
    expect(await av.vestingLength()).to.equal(10000);

  });

  it("can transfer XCAL in to contract", async function () {

    expect(await xcal.balanceOf(av.address)).to.equal(0);

    await xcal.mint(av.address, 1000);

    expect(await xcal.balanceOf(av.address)).to.equal(1000);

  });

  it("users can claim XCAL tokens", async function () {

    expect(await av.eligibilityChecker(carol.address, carolProof)).to.equal(false);
    await expect(av.connect(carol).claim(carolProof)).to.be.revertedWith("Not eligible");

    expect(await av.eligibilityChecker(alice.address, aliceProof)).to.equal(true);
    await expect(av.connect(alice).claim(aliceProof)).to.be.revertedWith("Nothing to claim");

    // fast forward time 1000 seconds
    await network.provider.send("evm_increaseTime", [1000]);
    await network.provider.send("evm_mine");

    expect(await av.amountClaimable(alice.address)).to.equal(100);

    await av.connect(alice).claim(aliceProof);

    expect(await av.amountClaimable(alice.address)).to.equal(0)
    expect(await xcal.balanceOf(alice.address)).to.equal(100);
    expect(await xcal.balanceOf(av.address)).to.equal(900);

    // fast forward time 4000 seconds to vesting midpoint
    await network.provider.send("evm_increaseTime", [4000]);
    await network.provider.send("evm_mine");

    expect(await av.amountClaimable(alice.address)).to.equal(400);

    await av.connect(alice).claim(aliceProof);

    expect(await av.amountClaimable(alice.address)).to.equal(0)
    expect(await xcal.balanceOf(alice.address)).to.equal(500);
    expect(await xcal.balanceOf(av.address)).to.equal(500);

    expect(await av.amountClaimedByUser(alice.address)).to.equal(500);

    expect(await av.amountClaimable(bob.address)).to.equal(500);

  });

  it("owner can withdraw XCAL", async () => {

    expect(await xcal.balanceOf(av.address)).to.equal(500);

    // only owner can call
    await expect(av.connect(bob).withdrawERC20(xcal.address, alice.address, 500)).to.be.revertedWith(
      "Ownable: caller is not the owner",
    );

    await av.withdrawERC20(xcal.address, owner.address, 500);

    expect(await xcal.balanceOf(owner.address)).to.equal(500);
    expect(await xcal.balanceOf(av.address)).to.equal(0);

  });

  
});