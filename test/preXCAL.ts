import { SignerWithAddress } from "@nomiclabs/hardhat-ethers/signers";
import chai from "chai";
import { solidity } from "ethereum-waffle";
import { ethers, network } from "hardhat";
import { XCAL, PreXCAL } from "../types";
import { units, currentTimestamp, days } from "./utils";

const { expect } = chai;

chai.use(solidity);

const vesting_controller_role =
  "0xc23e4cf9f9c5137c948ad4a95211794895d43271639a97b001bd23951d54c84a";

describe("PreXCAL", () => {
  let owner: SignerWithAddress;
  let xcal: XCAL, preXcal: PreXCAL;
  let vestingDelay = days(1);
  let vestingStart: number;
  let cliffDuration = days(1);
  let vestingDuration = days(365) * 2;

  beforeEach(async () => {
    const accounts = await ethers.getSigners();
    owner = accounts[0];

    const XCAL = await ethers.getContractFactory("XCAL");
    xcal = await XCAL.deploy(units(1000000000)); // 1B XCAL
    await xcal.deployed();
    const PreXCAL = await ethers.getContractFactory("PreXCAL");
    vestingStart = (await currentTimestamp()) + vestingDelay;

    preXcal = await PreXCAL.deploy(xcal.address);
    await preXcal.deployed();

    await preXcal.grantRole(vesting_controller_role, owner.address);
  });

  it("should mint PreXCAL tokens on new vesting", async () => {
    await xcal.approve(preXcal.address, units(1000000000));

    await preXcal.vestTokens(
      owner.address,
      units(1000000000),
      vestingStart,
      cliffDuration,
      vestingDuration
    );

    expect(await preXcal.balanceOf(owner.address)).to.equal(units(1000000000));
  });

  it("should burn all tokens on revoke", async () => {
    await xcal.approve(preXcal.address, units(1000000000));
    await preXcal.vestTokens(
      owner.address,
      units(1000000000),
      vestingStart,
      cliffDuration,
      vestingDuration
    );

    await preXcal.revoke(owner.address);

    expect(await preXcal.balanceOf(owner.address)).to.equal(0);
  });

  it("should burn tokens on release", async () => {
    await xcal.approve(preXcal.address, units(1000000000));
    await preXcal.vestTokens(
      owner.address,
      units(1000000000),
      vestingStart,
      cliffDuration,
      vestingDuration
    );

    await network.provider.send("evm_setNextBlockTimestamp", [
      vestingStart + vestingDuration / 2,
    ]);
    await preXcal.release();

    expect(await preXcal.balanceOf(owner.address)).to.be.closeTo(
      units(500000000),
      units(100) as any
    );
  });

  it("should not allow transfers", async () => {
    await xcal.approve(preXcal.address, units(1000000000));
    await preXcal.vestTokens(
      owner.address,
      units(1000000000),
      vestingStart,
      cliffDuration,
      vestingDuration
    );

    await expect(preXcal.transfer(owner.address, 1)).to.be.revertedWith(
      "Transfers are locked"
    );
  });
});