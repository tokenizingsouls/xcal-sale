// npx hardhat test test/Claim_test.js

const { expect } = require("chai");

describe("Claim", async () => {
  let owner, alice, bob;

  let xcal;
  let claim;

  before(async () => {
    [owner, alice, bob] = await ethers.getSigners();

    const MockXCAL = await ethers.getContractFactory("MockXCAL");
    const Claim = await ethers.getContractFactory("Claim");

    xcal = await MockXCAL.deploy();
    claim = await Claim.deploy(xcal.address);
  });

  it("has default values", async function () {
    expect(await claim.xcal()).to.equal(xcal.address);
  });

  it("can transfer XCAL in to contract", async function () {
    expect(await xcal.balanceOf(claim.address)).to.equal(0);

    await xcal.mint(claim.address, 1000);

    expect(await xcal.balanceOf(claim.address)).to.equal(1000);
  });

  it("owner can set XCAL balances", async function () {
    // can't set if not owner
    await expect(claim.connect(alice).setBalances([alice.address, bob.address], [200, 800])).to.be.revertedWith(
      "Ownable: caller is not the owner",
    );

    // can't set if array sizes differ
    await expect(claim.setBalances([alice.address, bob.address], [200, 400, 800])).to.be.revertedWith(
      "Array sizes differ",
    );

    await claim.setBalances([alice.address, bob.address], [200, 800]);

    expect(await claim.claimableAmount(alice.address)).to.equal(200);
    expect(await claim.claimableAmount(bob.address)).to.equal(800);
  });

  it("users can claim XCAL tokens", async function () {
    await expect(claim.connect(alice).claim(alice.address)).to.be.revertedWith("Pausable: paused");
    await claim.connect(owner).unpause();

    await claim.connect(alice).claim(alice.address);
    expect(await claim.claimableAmount(alice.address)).to.equal(0);
    expect(await xcal.balanceOf(alice.address)).to.equal(200);
    expect(await xcal.balanceOf(claim.address)).to.equal(800);

    // can't claim if no XCAL to claim
    await expect(claim.connect(alice).claim(alice.address)).to.be.revertedWith("Nothing to claim");

    await claim.connect(bob).claim(bob.address);
    expect(await claim.claimableAmount(alice.address)).to.equal(0);
    expect(await xcal.balanceOf(bob.address)).to.equal(800);
    expect(await xcal.balanceOf(claim.address)).to.equal(0);
  });
});
