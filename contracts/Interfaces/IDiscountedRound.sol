// SPDX-License-Identifier: MIT
pragma solidity ^0.8.15;

interface IDiscountedRound {

    function viewUserTokens(address _user) external view returns(uint);

    function viewUserDeposits(address _user, uint _tokenId) external view returns(uint);

}