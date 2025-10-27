// npx hardhat test test/MerkleClaim_test.js

const { expect } = require("chai");
const { MerkleTree } = require("merkletreejs");
const keccak256 = require("keccak256");

// pass merkletree object and string leaf, returns array of strings
const getProofFromHexLeaf = (tree, leaf) => {
  const hash = keccak256(leaf);
  const proof = tree.getHexProof(hash);
  return proof;
};


describe("MerkleClaim", async () => {


  let owner, alice, bob, carol;
  let xcal;
  let claim;

  let aliceProof, carolProof;


  before(async () => {

    [owner, alice, bob, carol] = await ethers.getSigners();


    let addresses = [
      alice.address,
      bob.address
    ];
    
    // pass array of strings, returns merkletree object
    const generateTreeFromHexLeafs = (leafs) => {
      tree = new MerkleTree(leafs, keccak256, {
        hashLeaves: true,
        sortPairs: true,
      });
      return tree;
    };
    
    let exampleMerkleTree = generateTreeFromHexLeafs(addresses);
    const rootHash = exampleMerkleTree.getHexRoot();

    aliceProof = getProofFromHexLeaf(exampleMerkleTree, alice.address);
    carolProof = getProofFromHexLeaf(exampleMerkleTree, carol.address);
    

    const MockXCAL = await ethers.getContractFactory("MockXCAL");
    const MerkleClaim = await ethers.getContractFactory("MerkleClaim");

    xcal = await MockXCAL.deploy();
    claim = await MerkleClaim.deploy(xcal.address, 100, rootHash);

  });


  it("has default values", async function () {

    expect(await claim.xcal()).to.equal(xcal.address);

  });

  it("can transfer XCAL in to contract", async function () {

    expect(await xcal.balanceOf(claim.address)).to.equal(0);

    await xcal.mint(claim.address, 1000);

    expect(await xcal.balanceOf(claim.address)).to.equal(1000);

  });

  it("users can claim XCAL tokens", async function () {

    expect(await claim.eligibilityChecker(carol.address, carolProof)).to.equal(false);
    
    await expect(claim.connect(carol).claim(carolProof)).to.be.revertedWith("Not eligible");

    expect(await claim.eligibilityChecker(alice.address, aliceProof)).to.equal(true);
    expect(await claim.claimed(alice.address)).to.equal(false);

    await claim.connect(alice).claim(aliceProof);
    
    expect(await claim.claimed(alice.address)).to.equal(true);
    expect(await xcal.balanceOf(alice.address)).to.equal(100);
    expect(await xcal.balanceOf(claim.address)).to.equal(900);

    await expect(claim.connect(alice).claim(aliceProof)).to.be.revertedWith("Can only claim once");

  });

  
});