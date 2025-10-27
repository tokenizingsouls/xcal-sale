import { task } from "hardhat/config";
import axios from "axios";
import fs from "fs";
import path from "path";
import BigNumber from "bignumber.js";

import { getOrCreateConfigFile } from "../deploy/utils";

const networkConfigs: { [network: string]: { [a: string]: string | number } } = {
  mainnet: {
    startBlock: 15416552,
    explorerURL: "https://api.etherscan.io/",
    apiKey: process.env.ETHERSCAN_API_KEY || "",
  },
  arbitrumOne: {
    startBlock: 21435117,
    explorerURL: "https://api.arbiscan.io/",
    apiKey: process.env.ARBSCAN_API_KEY || "",
  },
};

task("discounterRound-contributions", "get discounted round contributions").setAction(
  async (_, { network, ethers }) => {
    const config = getOrCreateConfigFile(network.name);
    if (!config.discountedRound) throw "No discountedRound field in network's config file";

    const networkConfig = networkConfigs[network.name];
    const { data } = await axios.get(
      `${networkConfig.explorerURL}/api?module=account&action=txlist&address=${config.discountedRound}&startblock=${networkConfig.startBlock}&sort=asc&apikey=${networkConfig.apiKey}`,
    );
    console.log({ transactions: data.result.length });

    const dcr = new ethers.Contract(
      config.discountedRound,
      (await ethers.getContractFactory("DiscountedRound")).interface,
      ethers.provider,
    );

    const userData: {
      [address: string]: {
        purchasedTokens: string;
        contributedUSD: string;
        ethValueUSD: string;
        ethTokens: string;
        daiTokens: string;
        fraxTokens: string;
        usdtTokens: string;
        usdcTokens: string;
      };
    } = {};
    const totals = { purchasedTokens: "0", contributedUSD: "0" };

    for (let i = 0; i < data.result.length; i++) {
      console.log({ i });
      const tx = data.result[i];
      if (!userData[tx.from])
        userData[tx.from] = {
          purchasedTokens: "0",
          contributedUSD: "0",
          ethValueUSD: "0",
          ethTokens: "0",
          daiTokens: "0",
          fraxTokens: "0",
          usdtTokens: "0",
          usdcTokens: "0",
        };

      if (tx.functionName === "buyWithEth()") {
        const tokensReponse = await dcr.viewUserTokens(tx.from, {
          blockTag: Number(tx.blockNumber),
          from: tx.from,
        });
        const totalTokens = new BigNumber(tokensReponse.toString()).div(10 ** 18).toFixed();
        const newEthTokens = new BigNumber(totalTokens).minus(userData[tx.from].purchasedTokens).toFixed();
        const newEthValueUSD = new BigNumber(newEthTokens).div(2).toFixed();

        // state
        userData[tx.from].ethTokens = new BigNumber(userData[tx.from].ethTokens).plus(newEthTokens).toFixed();
        userData[tx.from].ethValueUSD = new BigNumber(userData[tx.from].ethValueUSD).plus(newEthValueUSD).toFixed();

        userData[tx.from].purchasedTokens = new BigNumber(userData[tx.from].purchasedTokens)
          .plus(newEthTokens)
          .toFixed();
        userData[tx.from].contributedUSD = new BigNumber(userData[tx.from].contributedUSD)
          .plus(newEthValueUSD)
          .toFixed();

        totals.purchasedTokens = new BigNumber(totals.purchasedTokens).plus(newEthTokens).toFixed();
        totals.contributedUSD = new BigNumber(totals.contributedUSD).plus(newEthValueUSD).toFixed();
      } else if (tx.functionName === "buyWithStable(uint256 _amount, address _stable)") {
        const decodedData = dcr.interface.decodeFunctionData("buyWithStable", tx.input);
        const stable = decodedData._stable;
        const amountBN = decodedData._amount.toString();

        let newAmount = new BigNumber(amountBN).div(10 ** 18).toFixed();
        if ([config.USDT, config.USDC].includes(stable)) {
          newAmount = new BigNumber(amountBN).div(10 ** 6).toFixed();
        }
        const newTokens = new BigNumber(newAmount).times(2).toFixed();

        // state
        if (stable === config.DAI)
          userData[tx.from].daiTokens = new BigNumber(userData[tx.from].daiTokens).plus(newTokens).toFixed();
        if (stable === config.FRAX)
          userData[tx.from].fraxTokens = new BigNumber(userData[tx.from].fraxTokens).plus(newTokens).toFixed();
        if (stable === config.USDT)
          userData[tx.from].usdtTokens = new BigNumber(userData[tx.from].usdtTokens).plus(newTokens).toFixed();
        if (stable === config.USDC)
          userData[tx.from].usdcTokens = new BigNumber(userData[tx.from].usdcTokens).plus(newTokens).toFixed();

        userData[tx.from].purchasedTokens = new BigNumber(userData[tx.from].purchasedTokens).plus(newTokens).toFixed();
        userData[tx.from].contributedUSD = new BigNumber(userData[tx.from].contributedUSD).plus(newAmount).toFixed();

        totals.purchasedTokens = new BigNumber(totals.purchasedTokens).plus(newTokens).toFixed();
        totals.contributedUSD = new BigNumber(totals.contributedUSD).plus(newAmount).toFixed();
      } else if (tx.functionName === "depositorEtherWithdrawal(address _recipient)") {
        userData[tx.from].purchasedTokens = new BigNumber(userData[tx.from].purchasedTokens)
          .minus(userData[tx.from].ethTokens)
          .toFixed();
        userData[tx.from].contributedUSD = new BigNumber(userData[tx.from].contributedUSD)
          .minus(userData[tx.from].ethValueUSD)
          .toFixed();

        totals.purchasedTokens = new BigNumber(totals.purchasedTokens).minus(userData[tx.from].ethTokens).toFixed();
        totals.contributedUSD = new BigNumber(totals.contributedUSD).minus(userData[tx.from].ethValueUSD).toFixed();

        userData[tx.from].ethValueUSD = "0";
        userData[tx.from].ethTokens = "0";
      } else if (tx.functionName === "depositorStableWithdrawal(address _stable, address _recipient)") {
        const decodedData = dcr.interface.decodeFunctionData("depositorStableWithdrawal", tx.input);
        const stable = decodedData._stable;

        let withdrawTokens = "0";
        if (stable === config.DAI) {
          withdrawTokens = userData[tx.from].daiTokens;
          userData[tx.from].daiTokens = "0";
        }
        if (stable === config.FRAX) {
          withdrawTokens = userData[tx.from].fraxTokens;
          userData[tx.from].fraxTokens = "0";
        }
        if (stable === config.USDT) {
          withdrawTokens = userData[tx.from].usdtTokens;
          userData[tx.from].usdtTokens = "0";
        }
        if (stable === config.USDC) {
          withdrawTokens = userData[tx.from].usdcTokens;
          userData[tx.from].usdcTokens = "0";
        }
        const withdrawUsd = new BigNumber(withdrawTokens).div(2).toFixed();

        userData[tx.from].purchasedTokens = new BigNumber(userData[tx.from].purchasedTokens)
          .minus(withdrawTokens)
          .toFixed();
        userData[tx.from].contributedUSD = new BigNumber(userData[tx.from].contributedUSD).minus(withdrawUsd).toFixed();

        totals.purchasedTokens = new BigNumber(totals.purchasedTokens).minus(withdrawTokens).toFixed();
        totals.contributedUSD = new BigNumber(totals.contributedUSD).minus(withdrawUsd).toFixed();
      }
    }
    const configFilePath = path.join(__dirname, "data", network.name + "-dcr.json");
    fs.writeFileSync(configFilePath, JSON.stringify({ totals, userData }));
    console.log("All done.");
  },
);

task("publicRound-contributions", "get discounted round contributions").setAction(async (_, { network, ethers }) => {
  const config = getOrCreateConfigFile(network.name);
  if (!config.publicRound) throw "No publicRound field in network's config file";

  const networkConfig = networkConfigs[network.name];
  const { data: dcrData } = await axios.get(
    `${networkConfig.explorerURL}/api?module=account&action=txlist&address=${config.discountedRound}&startblock=${networkConfig.startBlock}&sort=asc&apikey=${networkConfig.apiKey}`,
  );
  const { data: prData } = await axios.get(
    `${networkConfig.explorerURL}/api?module=account&action=txlist&address=${config.publicRound}&startblock=${networkConfig.startBlock}&sort=asc&apikey=${networkConfig.apiKey}`,
  );

  const data = [...dcrData.result, ...prData.result];
  console.log({ transactions: data.length });

  const PublicRound = await ethers.getContractFactory("PublicRound");
  const publicRound = await PublicRound.attach(config.publicRound);

  const userData: {
    [address: string]: string;
  } = {};
  const totals = { purchasedTokens: "0", contributedUSD: "0" };

  // collect contributor's addresses
  const contributors = new Set();
  for (let i = 0; i < data.length; i++) {
    const tx = data[i];
    if (!tx.from) console.log({ tx });
    contributors.add(tx.from);
  }
  // collect last balance for each contributor
  for (let contributor of [...contributors] as string[]) {
    console.log({ contributor });
    const tokensReponse = await publicRound.viewUserXCAL(contributor);
    userData[contributor] = new BigNumber(tokensReponse.toString()).div(10 ** 18).toFixed();
    totals.purchasedTokens = new BigNumber(totals.purchasedTokens).plus(userData[contributor]).toFixed();
  }

  const configFilePath = path.join(__dirname, "data", network.name + "-publicRound.json");
  fs.writeFileSync(configFilePath, JSON.stringify({ totals, userData }));
  console.log("All done.");
});

task("dcr-aggregate-contributions", "get discounted round contributions").setAction(async ({}) => {
  const { totalPurchasedTokens, userData } = getDcrContributions();
  console.log({ totalPurchasedTokens, userData });
});

task("pr-aggregate-contributions", "get discounted round contributions").setAction(async ({}) => {
  const { totalPurchasedTokens, userData } = getPrContributions();
  console.log({ totalPurchasedTokens, userData });
});

//////////////////////////////////// UTIL FNs //////////////////////////////////////////////////

const getDcrContributions = () => {
  const arbData = JSON.parse(fs.readFileSync(path.join(__dirname, "data", "arbitrumOne-dcr.json")).toString());
  const mainnetData = JSON.parse(fs.readFileSync(path.join(__dirname, "data", "mainnet-dcr.json")).toString());
  const addresses = new Set([...Object.keys(arbData.userData), ...Object.keys(mainnetData.userData)]);
  const userData: { [c: string]: string } = {};
  let totalPurchasedTokens = "0";
  for (let contributor of [...addresses] as string[]) {
    let contribution = new BigNumber(arbData.userData[contributor]?.purchasedTokens || 0)
      .plus(mainnetData.userData[contributor]?.purchasedTokens || 0)
      .toFixed();
    contribution = new BigNumber(contribution).times(0.5).div(0.369).toFixed();

    userData[contributor] = contribution;
    totalPurchasedTokens = new BigNumber(totalPurchasedTokens).plus(contribution).toFixed();
  }

  return { totalPurchasedTokens, userData };
};

const getPrContributions = () => {
  const arbData = JSON.parse(fs.readFileSync(path.join(__dirname, "data", "arbitrumOne-publicRound.json")).toString());
  const mainnetData = JSON.parse(fs.readFileSync(path.join(__dirname, "data", "mainnet-publicRound.json")).toString());
  const addresses = new Set([...Object.keys(arbData.userData), ...Object.keys(mainnetData.userData)]);
  const userData: { [c: string]: string } = {};
  let totalPurchasedTokens = "0";
  for (let contributor of [...addresses] as string[]) {
    const contribution = new BigNumber(arbData.userData[contributor] || 0)
      .plus(mainnetData.userData[contributor] || 0)
      .toFixed();
    userData[contributor] = contribution;
    totalPurchasedTokens = new BigNumber(totalPurchasedTokens).plus(contribution).toFixed();
  }

  return { totalPurchasedTokens, userData };
};

task("claim-amounts", "get discounted round contributions").setAction(async ({}) => {
  const { totalPurchasedTokens: prTotal, userData: prUserData } = getPrContributions();
  const { totalPurchasedTokens: dcrTotal, userData: dcrUserData } = getDcrContributions();
  const userData: {
    [c: string]: {
      dcrTokens: string;
      airdrop: string;
      publicTokens: string;
      total: string;
    };
  } = {};

  // calculate dcr amounts and airdrop
  const totalAirdrop = new BigNumber(27000000).times(0.5).div(100).toFixed();

  Object.entries(dcrUserData).map(([address, amount]) => {
    const dcrTokens = amount;
    const airdrop = new BigNumber(amount).div(dcrTotal).times(totalAirdrop).toFixed();
    const total = new BigNumber(dcrTokens).plus(airdrop).toFixed();
    if (new BigNumber(total).gt(0)) {
      userData[address] = {
        dcrTokens,
        airdrop,
        publicTokens: "0",
        total,
      };
    }
  });

  // add any public round contributions on top
  Object.entries(prUserData).map(([address, amount]) => {
    if (userData[address]) {
      const publicTokens = new BigNumber(amount).minus(userData[address].dcrTokens).toFixed();
      if (new BigNumber(publicTokens).gt(0.000001)) {
        userData[address].publicTokens = publicTokens;
        userData[address].total = new BigNumber(userData[address].total).plus(publicTokens).toFixed();
      }
    } else {
      userData[address] = {
        dcrTokens: "0",
        airdrop: "0",
        publicTokens: amount,
        total: amount,
      };
    }
  });

  const totalClaim = Object.entries(userData).reduce((acc, [address, amounts]) => {
    return new BigNumber(acc).plus(amounts.total).toFixed();
  }, "0");
  const totalRounds = new BigNumber(totalClaim).minus(totalAirdrop).toFixed();

  const configFilePath = path.join(__dirname, "data", "claim-amounts.json");
  fs.writeFileSync(configFilePath, JSON.stringify({ totalClaim, totalRounds, totalAirdrop, userData }));
});
