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
 * @dev Chainlink price oracle interface
 */
import "@chainlink/contracts/src/v0.8/interfaces/AggregatorV3Interface.sol";

/**
 * @dev Makes mofifier nonReentrant available for use
 */
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";


contract PublicSaleL2 is Ownable, ReentrancyGuard {

    
    using SafeERC20 for IERC20;


    // --- VARIABLES -- //

    IERC20 usdc;
    AggregatorV3Interface internal priceFeed;

    uint public saleStartTime;
    uint public saleEndTime;

    uint public totalXCAL;

    uint public totalParticipants;
    uint public usdcDeposited;

    // Max cap on USDC raised
    uint256 public maxUsdcDeposits;


    // --- CONSTRUCTOR -- //

    /** 
     *  For production deployment, update AggregatorV3Interface argument within constructor with the following:
     *  ETH Main Net: 0x5f4eC3Df9cbd43714FE2740f5E3616155c5b8419
     *  Arbitrum: 0x639Fe6ab55C921f74e7fac1ee960C0B6293ba612
     
     *  USDC token on ETH main net: 0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48
     *  USDC token on Arbitrum: 0xFF970A61A04b1cA14834A43f5dE4533eBDDB5CC8
     */
    constructor(
        address _usdc,
        address _aggregatorContract
    ) {

        usdc = IERC20(_usdc);
       
        /**
         * Network: Arbitrum Rinkeby
         * Aggregator: ETH/USD
         * Address: 0x5f0423B1a6935dc5596e7A24d98532b67A0AeFd8
         */
        priceFeed = AggregatorV3Interface(_aggregatorContract);
    }

    

    // --- MAPPINGS -- //

    mapping(address => uint) deposits;


    // --- EVENTS --- //

    /** Emits on ETH deposit
     * @param purchaser - contract caller purchasing the tokens on behalf of beneficiary
     * @param beneficiary - address able to claim tokens after sale
     * @param value - amount of Ether deposited
     */
    event EtherDeposited(
        address indexed purchaser,
        address indexed beneficiary,
        uint256 value,
        uint256 usdcValue
    );

    /** Emits on USDC deposit
     * @param purchaser - contract caller purchasing the tokens on behalf of beneficiary
     * @param beneficiary - address able to claim tokens after sale
     * @param value - amount of USDC deposited
     */
    event UsdcDeposited(
        address indexed purchaser,
        address indexed beneficiary,
        uint256 value
    );

    

    // --- USER FUNCTIONS -- //

    
    /**
     * @dev Deposit Ether
     */
    function depositEther(address _beneficiary) public payable nonReentrant {

        require(
            _beneficiary != address(0),
            "invalid beneficiary address"
        );

        require(
            msg.value > 0,
            "invalid amount"
        );

        require(
            block.timestamp >= saleStartTime && block.timestamp < saleEndTime,
            "Sale not live"
        );

        // Update total sale participants
        if (deposits[_beneficiary] == 0) {
            totalParticipants += 1;
        }

        //uint usdcValue = msg.value * getLatestPrice();
        uint usdcValue = (msg.value * uint(testingPrice())) / (10**20); // TODO: test rounding error. Check 

        deposits[_beneficiary] += usdcValue;
        usdcDeposited += usdcValue;

        emit EtherDeposited(msg.sender, _beneficiary, msg.value, usdcValue);
    }


    /** Deposit fallback
     * @dev must be equivalent to depositEther(address beneficiary)
     */
    receive() external payable {
        
        depositEther(msg.sender);

    }


    /**
     * @dev Deposit USDC
     * @param _beneficiary - user able to claim XCAL after sale
     * @param _amount - amount of USDC (6 token decimals) to exchange
     * Note: USDC must already have been approved for spend
     */
    function depositUSDC(address _beneficiary, uint _amount) public nonReentrant {

        require(
            _beneficiary != address(0),
            "invalid beneficiary address"
        );

        require(
            _amount > 0,
            "invalid amount"
        );

        require(
            block.timestamp >= saleStartTime && block.timestamp < saleEndTime,
            "Sale not live"
        );

        usdc.safeTransferFrom(msg.sender, address(this), _amount);
        
        // Update total usdc sale participants
        if (deposits[_beneficiary] == 0) {
            totalParticipants += 1;
        }

        deposits[_beneficiary] += _amount;
        usdcDeposited += _amount;

        emit UsdcDeposited(msg.sender, _beneficiary, _amount);
    }


   



    
    



    // --- VIEW FUNCTIONS -- //

    function claimable(address _address) public view returns (uint) {
        
        return ((totalXCAL * deposits[_address]) / usdcDeposited);
    }




    // --- TESTING ONLY --- //
    function testingPrice() public pure returns (int) {
        return 100000000000; // $1000.00
    }



   
    /**
     * @dev Returns the latest price of ETH/USD as proposed by Chainlink's price oracle
     */
    function getLatestPrice() public view returns (int) {
        (
            /*uint80 roundID*/,
            int price,
            /*uint startedAt*/,
            /*uint timeStamp*/,
            /*uint80 answeredInRound*/
        ) = priceFeed.latestRoundData();

        return price;
    }


    /**
     * @dev Returns amount of USDC deposited for _address
     */
    function viewDeposits(address _address) public view returns(uint) {
        return deposits[_address];
    }

    

   
    


    // --- ONLY OWNER --- //

    /**
     * @dev Set the total number of XCAL tokens on sale
     * @param _total - total number of XCAL tokens on sale
     * Note: only callable by contract owner
     */
    // make so can only be set once? or totalXCAL only increases when XCAL is deposited in to contract?
    function setTotalXCAL(uint _total) public onlyOwner {

        require(
            totalXCAL == 0,
            "Parameter can only be set once"
        );

        totalXCAL = _total;
    }


    /**
     * @dev Set the start and end timestamps of the sale
     * @param _startTimestamp - unix timestamp of sale start
     * @param _endTimestamp - unix timestamp of sale end
     * Note: only callable by contract owner
     */
    function setSaleTimestamps(uint _startTimestamp, uint _endTimestamp) public onlyOwner {

        require(
            _endTimestamp > _startTimestamp,
            "sale cannot end before it starts"
        );

        saleStartTime = _startTimestamp;
        saleEndTime = _endTimestamp;
    }

    /**
     * @dev Set the USDC token contract address
     * @param _usdcAddress - USDC token contract address
     * Note: only callable by contract owner
     */
    function setUsdcAddress(address _usdcAddress) public onlyOwner {
        usdc = IERC20(_usdcAddress);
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

        IERC20(_token).transfer(_to, _amount);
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
