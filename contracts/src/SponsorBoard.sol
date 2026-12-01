// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IHolderFund} from "./Interfaces.sol";

/// @title SponsorBoard
/// @notice Anyone may pay to advertise on one of the four sector banners. The payment is held until
///         the admin approves the ad; then it is split between territory owners (through the reward
///         contract) and the admin. A rejected or withdrawn request is refunded in full.
/// @dev    UNAUDITED. TRUST ASSUMPTIONS: the admin decides which ads run and may take a running ad
///         down without a refund. The admin can never touch money held for a pending request, and the
///         owners' share can't be set below MIN_OWNERS_BPS.
contract SponsorBoard {
    uint256 public constant SECTORS = 4;
    uint256 public constant MAX_DAYS = 30;
    uint256 public constant MIN_OWNERS_BPS = 3000;
    uint256 public constant MAX_OWNERS_BPS = 10_000;
    uint256 private constant BPS = 10_000;

    enum Status {
        Pending,
        Approved,
        Rejected,
        Cancelled,
        TakenDown
    }

    struct Ad {
        address sponsor;
        uint8 sector;
        uint8 daysBooked;
        Status status;
        uint16 ownersBps; // fixed when requested, so a later change can't alter this payment's split
        uint40 start; // set on approval
        uint40 end;
        uint128 paid;
        bytes32 name; // up to 24 bytes of UTF-8
        bytes32 msg0; // message, up to 80 bytes across msg0..msg2
        bytes32 msg1;
        bytes32 msg2;
    }

    IHolderFund public immutable fund; // where the owners' share goes; fixed
    address public admin;
    uint256 public pricePerDay; // wei
    uint256 public ownersBps;
    uint256[4] public bookedUntil; // when each sector's approved ads run out

    Ad[] private _ads;
    mapping(address => uint256) public credit; // refunds and admin earnings, withdrawn by their owner

    uint256 public totalToOwners;
    uint256 public totalToAdmin;
    uint256 private _lock = 1;

    event AdRequested(uint256 indexed id, address indexed sponsor, uint256 sector, uint256 daysBooked, uint256 paid);
    event AdApproved(uint256 indexed id, uint256 start, uint256 end, uint256 toOwners, uint256 toAdmin);
    event AdClosed(uint256 indexed id, Status status);
    event TermsChanged(uint256 pricePerDay, uint256 ownersBps);
    event Withdrawal(address indexed account, uint256 amount);
    event AdminTransferred(address indexed from, address indexed to);

    error NotAllowed();
    error BadConfig();
    error BadRequest();
    error WrongPayment();
    error NotPending();
    error NotRunning();
    error NothingToWithdraw();
    error TransferFailed();
    error Reentrancy();

    modifier onlyAdmin() {
        if (msg.sender != admin) revert NotAllowed();
        _;
    }

    modifier nonReentrant() {
        if (_lock != 1) revert Reentrancy();
        _lock = 2;
        _;
        _lock = 1;
    }

    constructor(IHolderFund fund_, address admin_, uint256 pricePerDay_, uint256 ownersBps_) {
        if (address(fund_) == address(0) || admin_ == address(0)) revert BadConfig();
        fund = fund_;
        admin = admin_;
        _setTerms(pricePerDay_, ownersBps_);
    }

    function _setTerms(uint256 price, uint256 bps) private {
        if (price == 0 || price > type(uint96).max || bps < MIN_OWNERS_BPS || bps > MAX_OWNERS_BPS) revert BadConfig();
        pricePerDay = price;
        ownersBps = bps;
        emit TermsChanged(price, bps);
    }

    /// @notice Price and split for requests made from now on.
    function setTerms(uint256 price, uint256 bps) external onlyAdmin {
        _setTerms(price, bps);
    }

    function transferAdmin(address to) external onlyAdmin {
        if (to == address(0)) revert BadConfig();
        emit AdminTransferred(admin, to);
        admin = to;
    }

    /// @notice Pay for `daysBooked` days on a sector banner. Nothing is shown until the admin approves.
    function request(uint256 sector, uint256 daysBooked, bytes32 name, bytes32 msg0, bytes32 msg1, bytes32 msg2)
        external
        payable
        returns (uint256 id)
    {
        if (sector >= SECTORS || daysBooked == 0 || daysBooked > MAX_DAYS || name == 0) revert BadRequest();
        // Name: 24 bytes. Message: 32 + 32 + 16 = 80 bytes.
        if (uint256(name) << 192 != 0 || uint256(msg2) << 128 != 0) revert BadRequest();
        if (msg.value != pricePerDay * daysBooked) revert WrongPayment();
        id = _ads.length;
        _ads.push(
            Ad(msg.sender, uint8(sector), uint8(daysBooked), Status.Pending, uint16(ownersBps), 0, 0, uint128(msg.value), name, msg0, msg1, msg2)
        );
        emit AdRequested(id, msg.sender, sector, daysBooked, msg.value);
    }

    function _pending(uint256 id) private view returns (Ad storage ad) {
        if (id >= _ads.length) revert NotPending();
        ad = _ads[id];
        if (ad.status != Status.Pending) revert NotPending();
    }

    /// @notice Runs the ad after any already approved for that sector, and splits the payment.
    function approve(uint256 id) external onlyAdmin nonReentrant {
        Ad storage ad = _pending(id);
        uint256 start = bookedUntil[ad.sector] > block.timestamp ? bookedUntil[ad.sector] : block.timestamp;
        uint256 end = start + uint256(ad.daysBooked) * 1 days;
        bookedUntil[ad.sector] = end;
        ad.status = Status.Approved;
        ad.start = uint40(start);
        ad.end = uint40(end);
        uint256 toOwners = uint256(ad.paid) * ad.ownersBps / BPS;
        uint256 toAdmin = ad.paid - toOwners;
        credit[admin] += toAdmin;
        totalToOwners += toOwners;
        totalToAdmin += toAdmin;
        emit AdApproved(id, start, end, toOwners, toAdmin);
        fund.addCommunityEth{value: toOwners}();
    }

    function _refund(uint256 id, Ad storage ad, Status status) private {
        ad.status = status;
        credit[ad.sponsor] += ad.paid;
        emit AdClosed(id, status);
    }

    function reject(uint256 id) external onlyAdmin {
        _refund(id, _pending(id), Status.Rejected);
    }

    /// @notice A sponsor may take back a request that hasn't been approved.
    function cancel(uint256 id) external {
        Ad storage ad = _pending(id);
        if (ad.sponsor != msg.sender) revert NotAllowed();
        _refund(id, ad, Status.Cancelled);
    }

    /// @notice Stops showing an approved ad. No refund: its payment has already been split.
    function takeDown(uint256 id) external onlyAdmin {
        if (id >= _ads.length || _ads[id].status != Status.Approved || _ads[id].end <= block.timestamp) revert NotRunning();
        _ads[id].status = Status.TakenDown;
        emit AdClosed(id, Status.TakenDown);
    }

    function withdraw() external nonReentrant {
        uint256 amount = credit[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        credit[msg.sender] = 0;
        emit Withdrawal(msg.sender, amount);
        (bool ok,) = msg.sender.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    function adCount() external view returns (uint256) {
        return _ads.length;
    }

    function getAds(uint256 start, uint256 size) external view returns (Ad[] memory list) {
        uint256 end = start + size > _ads.length ? _ads.length : start + size;
        if (start >= end) return list;
        list = new Ad[](end - start);
        for (uint256 i = start; i < end; i++) list[i - start] = _ads[i];
    }
}
