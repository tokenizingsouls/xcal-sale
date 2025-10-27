// SPDX-License-Identifier: MIT
pragma solidity ^0.8.15;


/**
 * @dev Modifier 'onlyOwner' becomes available, where owner is the contract deployer
 */ 
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @dev ERC20 token interface
 */
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/**
 * @dev Allows use of SafeERC20 transfer functions
 */
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @dev Makes mofifier nonReentrant available for use
 */
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

/**
 * @dev Imports Discounted Round interface
 */
import "./Interfaces/IDiscountedRound.sol";





contract DCRWithdraw is Ownable, ReentrancyGuard {

    
    using SafeERC20 for IERC20;

    IDiscountedRound dcr;
    address[] stables;

    // set claimContract address on DCR contract to address of this contract
    constructor(
        address _dai,   // Eth main net: 0x6B175474E89094C44Da98b954EedeAC495271d0F  --- Arb: 0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1
        address _frax,  // Eth main net: 0x853d955aCEf822Db058eb8505911ED77F175b99e  --- Arb: 0x17FC002b466eEc40DaE837Fc4bE5c67993ddBd6F
        address _usdc,  // Eth main net: 0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48  --- Arb: 0xFF970A61A04b1cA14834A43f5dE4533eBDDB5CC8
        address _usdt,  // Eth main net: 0xdAC17F958D2ee523a2206206994597C13D831ec7  --- Arb: 0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9
        address _dcrAddress
        ) {
        
            stables = [_dai, _frax, _usdc, _usdt];
            dcr = IDiscountedRound(_dcrAddress);

    }


    // --- MAPPINGS --- //

    /* user -> (
        ETH: 0, 
        DAI: 1, 
        FRAX: 2,
        USDC: 3
        USDT: 4
        ) -> balance
    */
    mapping(address => mapping(uint => uint)) userWithdrawals;

    mapping(address => uint) withdrawnXCAL;


    // --- VIEW --- //

    /*
        ETH: 0, 
        DAI: 1, 
        FRAX: 2,
        USDC: 3
        USDT: 4
    
    function userBalance(address _user, uint _tokenId) public view returns(uint) {

        return dcr.viewUserDeposits(_user, _tokenId) - userWithdrawals[_user][_tokenId];
    }

    function withdrawals(address _user, uint _tokenId) public view returns(uint) {

        return userWithdrawals[_user][_tokenId];
    }

    function userXCAL(address _user) public view returns(uint) {

        return dcr.viewUserTokens(_user) - withdrawnXCAL[_user];
    }
    


    // --- USER --- //

    function withdraw(uint _amount, uint _tokenId) external {

        require(
            _tokenId <= 5,
            "Invalid tokenId"
        );

        require(
            userBalance(msg.sender, _tokenId) >= _amount,
            "Insufficient balance"
        );


        if (_tokenId == 0) { // ETH case

            userWithdrawals[msg.sender][0] += _amount;
            payable(msg.sender).transfer(_amount);

        } else {

            userWithdrawals[msg.sender][_tokenId] += _amount;
            IERC20(stables[_tokenId - 1]).safeTransfer(msg.sender, _amount);

        }
    }

    */



    // --- OWNER --- //

    /**
     * @dev Withdraw ERC20 tokens from contract
     * @param _token - address of token to withdraw
     * @param _to - recipient of token transfer
     * @param _amount - amount of tokens to trasnfer
     */
    function withdrawERC20(
        address _token,
        address _to,
        uint _amount
        ) external onlyOwner {

        require(
            _amount <= IERC20(_token).balanceOf(address(this)),
            "Withdrawal amount greater than contract balance"
        );

        IERC20(_token).safeTransfer(_to, _amount);
    }

    /**
     * @dev Withdraw Ether from contract
     * @param _to - recipient of transfer
     * @param _amount - amount of Ether to trasnfer (18 token decimals)
     */
    function withdrawEther(
        address payable _to,
        uint _amount
        ) external onlyOwner {

        require(
            _amount <= address(this).balance,
            "Withdrawal amount greater than contract balance"
        );

        _to.transfer(_amount);
    }

}
