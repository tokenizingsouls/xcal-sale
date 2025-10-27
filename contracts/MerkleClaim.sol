// SPDX-License-Identifier: UNLICENSED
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
 * @dev Allows verification of Merkle Tree proofs
 */
import "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";

/**
 * @dev Makes mofifier nonReentrant available for use
 */
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";


contract MerkleClaim is Ownable, ReentrancyGuard {


    using SafeERC20 for IERC20;

    IERC20 public xcal;

    bytes32 public root;

    uint public airdropAmount; // 18 decimal


    // --- CONSTRUCTOR --- //

    constructor(
        address _xcal, 
        uint _airdropAmount,
        bytes32 _root
    ) {
        xcal = IERC20(_xcal);
        airdropAmount = _airdropAmount;
        root = _root;
    }


    // --- MAPPINGS --- /

    mapping(address => bool) hasClaimed;


    // --- USER --- //

    function claim(bytes32[] memory _proof) external nonReentrant {

        require(
            hasClaimed[msg.sender] == false,
            "Can only claim once"
        );

        require(
            MerkleProof.verify(_proof, root, keccak256(abi.encodePacked(msg.sender))),
            "Not eligible"
        );

        hasClaimed[msg.sender] = true;

        IERC20(xcal).safeTransfer(msg.sender, airdropAmount);
    }


    // --- VIEW --- //

    function eligibilityChecker(address _user, bytes32[] memory _proof) external view returns(bool) {

        return MerkleProof.verify(_proof, root, keccak256(abi.encodePacked(_user)));
    }

    function claimed(address _user) public view returns(bool) {

        return hasClaimed[_user];
    }


    // --- OWNER --- /

    /**
     * @dev Set the root for Merkle Proof
     */
    function setRoot(bytes32 _newRoot) external onlyOwner {
        root = _newRoot;
    }

    /**
     * @dev Set airdropAmount per eligible address (18 decimal)
     */
    function setAirdropAmount(uint _airdropAmount) external onlyOwner {
        airdropAmount = _airdropAmount;
    }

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
    
}
