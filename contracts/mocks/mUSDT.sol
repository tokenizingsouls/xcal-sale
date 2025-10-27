// SPDX-License-Identifier: MIT
pragma solidity ^0.8.15;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract MockUSDT is ERC20 {
    constructor() ERC20("mockUSDT", "mUSDT") {}

    function mint(address user, uint256 amount) public {
        _mint(user, amount);
    }

    function decimals() public view virtual override returns (uint8) {
        return 6;
    }
}