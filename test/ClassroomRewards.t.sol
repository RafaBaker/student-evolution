// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.34;

import {Test} from "forge-std/Test.sol";
import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {CFactory} from "../contracts/CFactory.sol";
import {Classroom} from "../contracts/Classroom.sol";
import {RAMToken} from "../contracts/RAMToken.sol";

contract SixDecimalRAMToken is RAMToken {
    function decimals() public pure override returns (uint8) {
        return 6;
    }
}

contract ClassroomRewardsTest is Test {
    uint256 private constant START_TIME = 1000;
    uint256 private constant UPGRADE_COST = 10 ether;
    address private constant PLAYER = address(0xA11CE);
    address private constant OTHER_PLAYER = address(0xB0B);

    RAMToken private token;
    CFactory private factory;
    Classroom private classroom;

    event RAMClaimed(address indexed player, address indexed classroom, uint256 amount);
    event ClassroomUpgraded(address indexed player, uint256 newMultiplier);

    function setUp() public {
        vm.warp(START_TIME);
        token = new RAMToken();
        uint128[] memory rates = new uint128[](2);
        rates[0] = 1 ether;
        rates[1] = 3 ether;
        factory = new CFactory(address(token), rates);

        vm.prank(PLAYER);
        classroom = Classroom(factory.createClassroom());
    }

    function test_ClaimUsesEachRateOnlyForItsProductionPeriod() public {
        token.setTrustedFactory(address(factory));
        vm.warp(START_TIME + 10);
        assertEq(classroom.pendingRewards(), 20 ether);
        assertEq(token.balanceOf(PLAYER), 0);

        vm.prank(PLAYER);
        factory.mergeStudents(address(classroom), 1);
        assertEq(classroom.pendingRewards(), 20 ether);

        vm.warp(START_TIME + 15);
        vm.expectEmit(true, true, false, true, address(factory));
        emit RAMClaimed(PLAYER, address(classroom), 35 ether);
        vm.prank(PLAYER);
        assertEq(factory.claimRewards(address(classroom)), 35 ether);

        assertEq(token.balanceOf(PLAYER), 35 ether);
        assertEq(classroom.pendingRewards(), 0);
        vm.expectRevert(bytes("Sem recompensas pendentes"));
        vm.prank(PLAYER);
        factory.claimRewards(address(classroom));
        assertEq(token.balanceOf(PLAYER), 35 ether);
    }

    function test_UpgradeMultipliesFutureProductionAndSurvivesMerge() public {
        token.setTrustedFactory(address(factory));
        _fundClassroom(token, address(classroom), UPGRADE_COST);
        vm.prank(PLAYER);
        Classroom otherClassroom = Classroom(factory.createClassroom());
        assertEq(classroom.effectiveProductionRate(), 2 ether);

        vm.warp(START_TIME + 10);
        vm.expectEmit(true, false, false, true, address(classroom));
        emit ClassroomUpgraded(PLAYER, 150);
        vm.prank(PLAYER);
        factory.upgradeClassroom(address(classroom));

        assertEq(classroom.pendingRewards(), 20 ether);
        assertEq(classroom.productionRate(), 2 ether);
        assertEq(classroom.effectiveProductionRate(), 3 ether);
        assertEq(otherClassroom.productionMultiplier(), 100);

        vm.warp(START_TIME + 15);
        vm.prank(PLAYER);
        factory.mergeStudents(address(classroom), 1);
        assertEq(classroom.pendingRewards(), 35 ether);
        assertEq(classroom.effectiveProductionRate(), 4.5 ether);

        vm.warp(START_TIME + 17);
        vm.prank(PLAYER);
        assertEq(factory.claimRewards(address(classroom)), 44 ether);
    }

    function test_UpgradeRequiresOwnerAndCanBeAppliedOnce() public {
        _fundClassroom(token, address(classroom), 2 * UPGRADE_COST);
        vm.expectRevert(bytes("Voce nao eh o dono da sala..."));
        vm.prank(OTHER_PLAYER);
        factory.upgradeClassroom(address(classroom));

        vm.expectRevert(bytes("Apenas a Fabrica pode realizar essa operacao"));
        vm.prank(PLAYER);
        classroom.upgradeClassroom();

        vm.prank(PLAYER);
        factory.upgradeClassroom(address(classroom));

        vm.expectRevert(bytes("Sala ja melhorada"));
        vm.prank(PLAYER);
        factory.upgradeClassroom(address(classroom));
        assertEq(token.balanceOf(address(classroom)), UPGRADE_COST);
    }

    function test_UpgradeBurnsOnlyThePriceFromTheClassroom() public {
        _fundClassroom(token, address(classroom), UPGRADE_COST + 1 ether);
        token.issueToken(PLAYER, 4 ether);
        uint256 supplyBefore = token.totalSupply();

        vm.prank(PLAYER);
        factory.upgradeClassroom(address(classroom));

        assertEq(token.balanceOf(address(classroom)), 1 ether);
        assertEq(token.balanceOf(PLAYER), 4 ether);
        assertEq(token.totalSupply(), supplyBefore - UPGRADE_COST);
    }

    function test_UpgradeRevertsWithInsufficientClassroomBalance() public {
        uint256 classroomBalance = UPGRADE_COST - 1;
        _fundClassroom(token, address(classroom), classroomBalance);
        token.issueToken(PLAYER, UPGRADE_COST);
        vm.warp(START_TIME + 10);

        vm.expectRevert(
            abi.encodeWithSelector(
                IERC20Errors.ERC20InsufficientBalance.selector, address(classroom), classroomBalance, UPGRADE_COST
            )
        );
        vm.prank(PLAYER);
        factory.upgradeClassroom(address(classroom));

        assertEq(classroom.productionMultiplier(), 100);
        assertEq(token.balanceOf(address(classroom)), classroomBalance);
        assertEq(token.balanceOf(PLAYER), UPGRADE_COST);
        vm.warp(START_TIME + 12);
        assertEq(classroom.pendingRewards(), 24 ether);
    }

    function test_UpgradeUsesTheTokensDecimals() public {
        RAMToken sixDecimalToken = new SixDecimalRAMToken();
        uint128[] memory rates = new uint128[](2);
        rates[0] = 1e6;
        rates[1] = 3e6;
        CFactory sixDecimalFactory = new CFactory(address(sixDecimalToken), rates);

        vm.prank(PLAYER);
        address sixDecimalClassroom = sixDecimalFactory.createClassroom();
        _fundClassroom(sixDecimalToken, sixDecimalClassroom, 12e6);

        vm.prank(PLAYER);
        sixDecimalFactory.upgradeClassroom(sixDecimalClassroom);

        assertEq(sixDecimalToken.balanceOf(sixDecimalClassroom), 2e6);
    }

    function test_UpgradeCarriesFractionalProductionBetweenClaims() public {
        uint128[] memory rates = new uint128[](2);
        rates[0] = 1;
        rates[1] = 1;
        CFactory lowRateFactory = new CFactory(address(token), rates);
        token.setTrustedFactory(address(lowRateFactory));

        vm.prank(PLAYER);
        address lowRateClassroom = lowRateFactory.createClassroom();
        _fundClassroom(token, lowRateClassroom, UPGRADE_COST);

        vm.startPrank(PLAYER);
        lowRateFactory.mergeStudents(lowRateClassroom, 1);
        lowRateFactory.upgradeClassroom(lowRateClassroom);

        vm.warp(START_TIME + 1);
        assertEq(lowRateFactory.claimRewards(lowRateClassroom), 1);
        vm.warp(START_TIME + 2);
        assertEq(lowRateFactory.claimRewards(lowRateClassroom), 2);
        vm.stopPrank();
        assertEq(token.balanceOf(PLAYER), 3);
    }

    function test_TwoClonesProduceTheSameCurrencyForThePlayer() public {
        token.setTrustedFactory(address(factory));
        vm.prank(PLAYER);
        address secondClassroom = factory.createClassroom();
        vm.warp(START_TIME + 5);

        vm.startPrank(PLAYER);
        factory.claimRewards(address(classroom));
        factory.claimRewards(secondClassroom);
        vm.stopPrank();

        assertEq(token.balanceOf(PLAYER), 20 ether);
    }

    function test_FailedEmissionPreservesPendingRewards() public {
        vm.warp(START_TIME + 10);
        vm.expectRevert(bytes("Fabrica nao configurada"));
        vm.prank(PLAYER);
        factory.claimRewards(address(classroom));

        assertEq(classroom.pendingRewards(), 20 ether);
        assertEq(token.balanceOf(PLAYER), 0);
        token.setTrustedFactory(address(factory));
        vm.prank(PLAYER);
        assertEq(factory.claimRewards(address(classroom)), 20 ether);
    }

    function test_OnlyOwnerCanClaimAndOnlyRegisteredCloneCanEmit() public {
        token.setTrustedFactory(address(factory));
        vm.warp(START_TIME + 10);

        vm.expectRevert(bytes("Voce nao eh o dono da sala..."));
        vm.prank(OTHER_PLAYER);
        factory.claimRewards(address(classroom));

        vm.expectRevert(bytes("Sala nao registrada"));
        vm.prank(OTHER_PLAYER);
        token.issueToken(OTHER_PLAYER, 1 ether);

        vm.expectRevert(bytes("Destinatario deve ser o dono da sala"));
        vm.prank(address(classroom));
        token.issueToken(OTHER_PLAYER, 1 ether);
    }

    function test_ManuallyAuthorizedIssuerCanStillEmit() public {
        token.setSalasAutorizadas(address(this), true);
        token.issueToken(PLAYER, 1 ether);
        assertEq(token.balanceOf(PLAYER), 1 ether);
    }

    function _fundClassroom(RAMToken paymentToken, address classroomAddress, uint256 amount) private {
        paymentToken.setSalasAutorizadas(address(this), true);
        paymentToken.issueToken(PLAYER, amount);
        vm.prank(PLAYER);
        paymentToken.transfer(classroomAddress, amount);
    }
}
