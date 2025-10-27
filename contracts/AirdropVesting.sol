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
/**
 * @dev Exposes 'whenNotPaused' modifier and '_pause', '_unpause' methods
 */
import "@openzeppelin/contracts/security/Pausable.sol";


contract AirdropVesting is Ownable, Pausable, ReentrancyGuard {


    using SafeERC20 for IERC20;

    IERC20 public xcal;

    bytes32 public root;

    uint public airdropAmount; // 18 decimal
    uint public vestingLength;
    uint public vestingStart;


    // --- CONSTRUCTOR --- //

    constructor(
        address _xcal,
        uint _airdropAmount,
        uint _vestingStart,
        uint _vestingLength,
        bytes32 _root
    ) {

        xcal = IERC20(_xcal);
        airdropAmount = _airdropAmount;
        vestingStart = _vestingStart;
        vestingLength = _vestingLength;
        root = _root;

        _pause();
    }


    // --- EVENTS --- //
    event Claimed(address indexed user, uint amountClaimed);


    // --- MAPPINGS --- /

    mapping(address => uint) amountClaimed;


    // --- USER --- //

    function claim(bytes32[] memory _proof) external nonReentrant whenNotPaused {

        uint amount = amountClaimable(msg.sender);

        require(
            MerkleProof.verify(_proof, root, keccak256(abi.encodePacked(msg.sender))),
            "Not eligible"
        );

        require(
            amount > 0,
            "Nothing to claim"
        );

        amountClaimed[msg.sender] += amount;

        IERC20(xcal).safeTransfer(msg.sender, amount);

        emit Claimed(msg.sender, amount);
    }


    // --- VIEW --- //

    function eligibilityChecker(address _user, bytes32[] memory _proof) external view returns(bool) {
        return MerkleProof.verify(_proof, root, keccak256(abi.encodePacked(_user)));
    }

    function amountClaimable(address _user) public view returns(uint) {

        if (block.timestamp < vestingStart) {
            return 0;
        }
        
        return (airdropAmount*(block.timestamp - vestingStart)/(vestingLength)) - amountClaimed[_user];
    }

    function amountClaimedByUser(address _user) public view returns(uint) {
        return amountClaimed[_user];
    }


    // --- OWNER --- /

    /**
     * @dev Set the root for Merkle Proof
     */
    function setRoot(bytes32 _newRoot) external onlyOwner {
        root = _newRoot;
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

    /**
     * @dev Pause claiming
     */
     function pause() external onlyOwner {
        _pause();
    }

    /**
     * @dev Resume claiming
     */
    function unpause() external onlyOwner {
        _unpause();
    }
}
