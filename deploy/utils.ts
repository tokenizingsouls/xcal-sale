import fs from "fs";
import path from "path";

export const getOrCreateConfigFile = (networkName: string) => {
  const configFilePath = path.join(__dirname, "config", networkName + ".json");
  if (fs.existsSync(configFilePath)) {
    const config = JSON.parse(fs.readFileSync(configFilePath).toString());
    return config;
  }
  fs.writeFileSync(configFilePath, JSON.stringify({}));
  return {};
};

export const setNetworkConfig = (networkName: string, config: Record<string, string>) => {
  const configFilePath = path.join(__dirname, "config", networkName + ".json");
  fs.writeFileSync(configFilePath, JSON.stringify(config));
};
