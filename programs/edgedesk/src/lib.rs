use anchor_lang::prelude::*;
use anchor_lang::solana_program::{
    instruction::{AccountMeta, Instruction},
    program::{get_return_data, invoke, set_return_data},
};

declare_id!("2GbTP6bVAPVZt7EUu5doNtZhBjcdNJEzWBRtzoujwezR");

const DOMAIN: &[u8] = b"EDGEDESK_PREDICTION_V1";
const TXLINE_PROGRAM: Pubkey = pubkey!("6pW64gN1s2uqjHkn1unFeEjAwJkPGHoppGvS715wyP2J");
const TXLINE_VALIDATE_STAT_DISCRIMINATOR: [u8; 8] = [107, 197, 232, 90, 191, 136, 105, 185];
const FULL_MATCH_PERIOD: i32 = 4;
const MILLISECONDS_PER_DAY: i64 = 86_400_000;
const CONFIDENCE_BUDGET: u16 = 500;

#[program]
pub mod edgedesk {
    use super::*;

    pub fn initialize_config(ctx: Context<InitializeConfig>) -> Result<()> {
        let config = &mut ctx.accounts.config;
        config.authority = ctx.accounts.authority.key();
        config.bump = ctx.bumps.config;
        Ok(())
    }

    pub fn create_profile(ctx: Context<CreateProfile>) -> Result<()> {
        let profile = &mut ctx.accounts.profile;
        profile.owner = ctx.accounts.owner.key();
        profile.available_confidence = CONFIDENCE_BUDGET;
        profile.bump = ctx.bumps.profile;
        Ok(())
    }

    pub fn register_fixture(
        ctx: Context<RegisterFixture>,
        fixture_id: u64,
        participant_one_team: String,
        participant_two_team: String,
        kickoff: i64,
    ) -> Result<()> {
        require!(
            participant_one_team.len() <= 32 && participant_two_team.len() <= 32,
            EdgeError::TeamNameTooLong
        );
        let fixture = &mut ctx.accounts.fixture;
        if fixture.fixture_id == 0 {
            require!(fixture_id != 0, EdgeError::InvalidFixture);
            require!(
                kickoff > Clock::get()?.unix_timestamp,
                EdgeError::InvalidKickoff
            );
            fixture.fixture_id = fixture_id;
            fixture.participant_one_team = participant_one_team;
            fixture.participant_two_team = participant_two_team;
            fixture.kickoff = kickoff;
            fixture.status = FixtureStatus::Scheduled;
            fixture.bump = ctx.bumps.fixture;
        } else {
            require!(
                fixture.fixture_id == fixture_id
                    && fixture.participant_one_team == participant_one_team
                    && fixture.participant_two_team == participant_two_team
                    && fixture.kickoff == kickoff,
                EdgeError::FixtureMismatch
            );
        }
        Ok(())
    }

    pub fn create_challenge(
        ctx: Context<CreateChallenge>,
        nonce: u64,
        team: u8,
        commitment: [u8; 32],
        confidence: u16,
    ) -> Result<()> {
        validate_confidence(confidence)?;
        require!(team <= 1, EdgeError::InvalidTeam);
        require_keys_neq!(
            ctx.accounts.challenger.key(),
            ctx.accounts.invitee.key(),
            EdgeError::SelfChallenge
        );
        require!(
            Clock::get()?.unix_timestamp < ctx.accounts.fixture.kickoff,
            EdgeError::ChallengeClosed
        );

        lock_confidence(&mut ctx.accounts.challenger_profile, confidence)?;
        let challenge = &mut ctx.accounts.challenge;
        challenge.fixture = ctx.accounts.fixture.key();
        challenge.fixture_id = ctx.accounts.fixture.fixture_id;
        challenge.challenger = ctx.accounts.challenger.key();
        challenge.invitee = ctx.accounts.invitee.key();
        challenge.team = team;
        challenge.kickoff = ctx.accounts.fixture.kickoff;
        challenge.nonce = nonce;
        challenge.challenger_prediction = ctx.accounts.prediction.key();
        challenge.status = ChallengeStatus::Open;
        challenge.bump = ctx.bumps.challenge;

        initialize_prediction(
            &mut ctx.accounts.prediction,
            ctx.accounts.challenger.key(),
            challenge.key(),
            commitment,
            confidence,
            ctx.bumps.prediction,
        );
        Ok(())
    }

    pub fn accept_challenge(
        ctx: Context<AcceptChallenge>,
        commitment: [u8; 32],
        confidence: u16,
    ) -> Result<()> {
        validate_confidence(confidence)?;
        let now = Clock::get()?.unix_timestamp;
        let challenge = &mut ctx.accounts.challenge;
        require!(
            challenge.status == ChallengeStatus::Open,
            EdgeError::InvalidChallengeState
        );
        require!(now < challenge.kickoff, EdgeError::ChallengeClosed);
        require_keys_eq!(
            challenge.invitee,
            ctx.accounts.invitee.key(),
            EdgeError::WrongInvitee
        );

        lock_confidence(&mut ctx.accounts.invitee_profile, confidence)?;
        challenge.invitee_prediction = ctx.accounts.prediction.key();
        challenge.status = ChallengeStatus::Committed;
        initialize_prediction(
            &mut ctx.accounts.prediction,
            ctx.accounts.invitee.key(),
            challenge.key(),
            commitment,
            confidence,
            ctx.bumps.prediction,
        );
        Ok(())
    }

    pub fn reveal_prediction(
        ctx: Context<RevealPrediction>,
        choice: bool,
        salt: [u8; 32],
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let challenge = &ctx.accounts.challenge;
        let prediction = &mut ctx.accounts.prediction;
        require!(
            challenge.status == ChallengeStatus::Committed
                || challenge.status == ChallengeStatus::Revealed,
            EdgeError::InvalidChallengeState
        );
        require!(now < challenge.kickoff, EdgeError::RevealClosed);
        require!(
            prediction.status == PredictionStatus::Committed,
            EdgeError::AlreadyRevealed
        );

        let expected = commitment_hash(
            &crate::ID,
            &challenge.key(),
            &ctx.accounts.owner.key(),
            choice,
            prediction.confidence,
            &salt,
        );
        require!(expected == prediction.commitment, EdgeError::InvalidReveal);
        prediction.choice = choice;
        prediction.salt = salt;
        prediction.status = PredictionStatus::Revealed;
        prediction.revealed_at = now;
        Ok(())
    }

    pub fn mark_revealed(ctx: Context<MarkRevealed>) -> Result<()> {
        require!(
            ctx.accounts.challenge.status == ChallengeStatus::Committed
                || ctx.accounts.challenge.status == ChallengeStatus::Revealed,
            EdgeError::InvalidChallengeState
        );
        require!(
            ctx.accounts.challenger_prediction.status == PredictionStatus::Revealed,
            EdgeError::BothRevealsRequired
        );
        require!(
            ctx.accounts.invitee_prediction.status == PredictionStatus::Revealed,
            EdgeError::BothRevealsRequired
        );
        if ctx.accounts.challenge.status == ChallengeStatus::Committed {
            ctx.accounts.challenge.status = ChallengeStatus::Revealed;
        }
        Ok(())
    }

    pub fn settle_prediction(
        ctx: Context<SettlePrediction>,
        txline_instruction_data: Vec<u8>,
    ) -> Result<()> {
        require!(
            ctx.accounts.challenge.status == ChallengeStatus::Revealed
                || ctx.accounts.challenge.status == ChallengeStatus::Settling,
            EdgeError::InvalidChallengeState
        );
        require!(
            Clock::get()?.unix_timestamp >= ctx.accounts.challenge.kickoff,
            EdgeError::MatchNotStarted
        );
        require!(
            ctx.accounts.prediction.status == PredictionStatus::Revealed,
            EdgeError::PredictionNotRevealed
        );
        validate_txline_instruction(
            &ctx.accounts.challenge,
            &ctx.accounts.daily_scores_merkle_roots,
            &txline_instruction_data,
        )?;
        let proposition_true = invoke_txline(
            &ctx.accounts.txline_program,
            &ctx.accounts.daily_scores_merkle_roots,
            txline_instruction_data,
        )?;
        let prediction = &mut ctx.accounts.prediction;
        prediction.proven_value = if proposition_true { 1 } else { 0 };
        prediction.correct = prediction.choice == proposition_true;
        prediction.status = PredictionStatus::Settled;
        prediction.settled_at = Clock::get()?.unix_timestamp;
        ctx.accounts.challenge.status = ChallengeStatus::Settling;
        Ok(())
    }

    /// Stateless diagnostic for the deployment gate. It executes the identical
    /// CPI verification used by settlement but cannot mutate prediction state.
    pub fn verify_txline(
        ctx: Context<VerifyTxline>,
        txline_instruction_data: Vec<u8>,
    ) -> Result<()> {
        let result = invoke_txline(
            &ctx.accounts.txline_program,
            &ctx.accounts.daily_scores_merkle_roots,
            txline_instruction_data,
        )?;
        set_return_data(&[u8::from(result)]);
        Ok(())
    }

    /// Stateless trust-boundary probe. This validates the exact fixture/team
    /// proposition before executing the same TxLINE CPI used by settlement.
    pub fn verify_bound_txline(
        ctx: Context<VerifyTxline>,
        fixture_id: u64,
        team: u8,
        txline_instruction_data: Vec<u8>,
    ) -> Result<()> {
        require!(team <= 1, EdgeError::InvalidTeam);
        validate_txline_binding(
            fixture_id,
            team,
            ctx.accounts.daily_scores_merkle_roots.key(),
            &txline_instruction_data,
        )?;
        let result = invoke_txline(
            &ctx.accounts.txline_program,
            &ctx.accounts.daily_scores_merkle_roots,
            txline_instruction_data,
        )?;
        set_return_data(&[u8::from(result)]);
        Ok(())
    }

    pub fn finalize_challenge(ctx: Context<FinalizeChallenge>) -> Result<()> {
        let challenge = &mut ctx.accounts.challenge;
        require!(
            challenge.status == ChallengeStatus::Settling,
            EdgeError::InvalidChallengeState
        );
        require!(
            ctx.accounts.challenger_prediction.status == PredictionStatus::Settled,
            EdgeError::BothSettlementsRequired
        );
        require!(
            ctx.accounts.invitee_prediction.status == PredictionStatus::Settled,
            EdgeError::BothSettlementsRequired
        );

        apply_prediction(
            &mut ctx.accounts.challenger_profile,
            &ctx.accounts.challenger_prediction,
        )?;
        apply_prediction(
            &mut ctx.accounts.invitee_profile,
            &ctx.accounts.invitee_prediction,
        )?;
        match (
            ctx.accounts.challenger_prediction.correct,
            ctx.accounts.invitee_prediction.correct,
        ) {
            (true, false) => {
                ctx.accounts.challenger_profile.wins += 1;
                ctx.accounts.invitee_profile.losses += 1;
                challenge.result = ChallengeResult::ChallengerWon;
            }
            (false, true) => {
                ctx.accounts.invitee_profile.wins += 1;
                ctx.accounts.challenger_profile.losses += 1;
                challenge.result = ChallengeResult::InviteeWon;
            }
            _ => {
                ctx.accounts.challenger_profile.draws += 1;
                ctx.accounts.invitee_profile.draws += 1;
                challenge.result = ChallengeResult::Draw;
            }
        }
        ctx.accounts.challenger_profile.challenges += 1;
        ctx.accounts.invitee_profile.challenges += 1;
        challenge.status = ChallengeStatus::Finalized;
        challenge.finalized_at = Clock::get()?.unix_timestamp;
        Ok(())
    }

    pub fn cancel_challenge(ctx: Context<CancelChallenge>) -> Result<()> {
        require!(
            ctx.accounts.challenge.status == ChallengeStatus::Open,
            EdgeError::CannotCancel
        );
        release_confidence(
            &mut ctx.accounts.challenger_profile,
            ctx.accounts.prediction.confidence,
        )?;
        Ok(())
    }

    pub fn expire_open_challenge(ctx: Context<ExpireOpenChallenge>) -> Result<()> {
        require!(
            ctx.accounts.challenge.status == ChallengeStatus::Open,
            EdgeError::InvalidChallengeState
        );
        require!(
            Clock::get()?.unix_timestamp >= ctx.accounts.challenge.kickoff,
            EdgeError::ChallengeNotExpired
        );
        release_confidence(
            &mut ctx.accounts.challenger_profile,
            ctx.accounts.challenger_prediction.confidence,
        )?;
        ctx.accounts.challenge.status = ChallengeStatus::Expired;
        Ok(())
    }

    pub fn expire_committed_challenge(ctx: Context<ExpireCommittedChallenge>) -> Result<()> {
        require!(
            ctx.accounts.challenge.status == ChallengeStatus::Committed,
            EdgeError::InvalidChallengeState
        );
        require!(
            Clock::get()?.unix_timestamp >= ctx.accounts.challenge.kickoff,
            EdgeError::ChallengeNotExpired
        );
        let both_revealed = ctx.accounts.challenger_prediction.status == PredictionStatus::Revealed
            && ctx.accounts.invitee_prediction.status == PredictionStatus::Revealed;
        require!(!both_revealed, EdgeError::BothRevealsReady);
        release_confidence(
            &mut ctx.accounts.challenger_profile,
            ctx.accounts.challenger_prediction.confidence,
        )?;
        release_confidence(
            &mut ctx.accounts.invitee_profile,
            ctx.accounts.invitee_prediction.confidence,
        )?;
        ctx.accounts.challenge.status = ChallengeStatus::Expired;
        Ok(())
    }
}

fn validate_confidence(confidence: u16) -> Result<()> {
    require!(
        [25, 50, 75, 100].contains(&confidence),
        EdgeError::InvalidConfidence
    );
    Ok(())
}

fn invoke_txline<'info>(
    txline_program: &UncheckedAccount<'info>,
    daily_scores_merkle_roots: &UncheckedAccount<'info>,
    txline_instruction_data: Vec<u8>,
) -> Result<bool> {
    require_keys_eq!(
        txline_program.key(),
        TXLINE_PROGRAM,
        EdgeError::InvalidTxlineProgram
    );
    require!(txline_program.executable, EdgeError::InvalidTxlineProgram);
    let ix = Instruction {
        program_id: TXLINE_PROGRAM,
        accounts: vec![AccountMeta::new_readonly(
            daily_scores_merkle_roots.key(),
            false,
        )],
        data: txline_instruction_data,
    };
    invoke(
        &ix,
        &[
            daily_scores_merkle_roots.to_account_info(),
            txline_program.to_account_info(),
        ],
    )?;
    let (program_id, data) = get_return_data().ok_or(EdgeError::MissingTxlineReturnData)?;
    require_keys_eq!(
        program_id,
        TXLINE_PROGRAM,
        EdgeError::InvalidTxlineReturnData
    );
    require!(!data.is_empty(), EdgeError::InvalidTxlineReturnData);
    Ok(data[0] == 1)
}

fn validate_txline_instruction(
    challenge: &Account<Challenge>,
    daily_scores_merkle_roots: &UncheckedAccount,
    instruction_data: &[u8],
) -> Result<()> {
    validate_txline_binding(
        challenge.fixture_id,
        challenge.team,
        daily_scores_merkle_roots.key(),
        instruction_data,
    )
}

fn validate_txline_binding(
    challenge_fixture_id: u64,
    challenge_team: u8,
    daily_scores_merkle_roots: Pubkey,
    instruction_data: &[u8],
) -> Result<()> {
    require!(
        instruction_data.len() > 8,
        EdgeError::InvalidTxlineInstruction
    );
    require!(
        instruction_data[..8] == TXLINE_VALIDATE_STAT_DISCRIMINATOR,
        EdgeError::InvalidTxlineInstruction
    );

    let args = TxlineValidateStatArgs::try_from_slice(&instruction_data[8..])
        .map_err(|_| error!(EdgeError::InvalidTxlineInstruction))?;
    let fixture_id =
        i64::try_from(challenge_fixture_id).map_err(|_| error!(EdgeError::InvalidFixture))?;
    let expected_stat_key = u32::from(challenge_team) + 1;

    require!(
        args.fixture_summary.fixture_id == fixture_id,
        EdgeError::TxlineFixtureMismatch
    );
    require!(
        args.stat_a.stat_to_prove.key == expected_stat_key,
        EdgeError::TxlineStatMismatch
    );
    require!(
        args.stat_a.stat_to_prove.period == FULL_MATCH_PERIOD,
        EdgeError::TxlinePeriodMismatch
    );
    require!(
        args.predicate.threshold == 0,
        EdgeError::TxlinePredicateMismatch
    );
    require!(
        args.predicate.comparison == TxlineComparison::GreaterThan,
        EdgeError::TxlinePredicateMismatch
    );
    require!(
        args.stat_b.is_none() && args.op.is_none(),
        EdgeError::TxlinePredicateMismatch
    );

    let epoch_day = args.ts.div_euclid(MILLISECONDS_PER_DAY);
    require!(
        (0..=i64::from(u16::MAX)).contains(&epoch_day),
        EdgeError::InvalidTxlineRoot
    );
    let epoch_day_bytes = (epoch_day as u16).to_le_bytes();
    let (expected_root, _) =
        Pubkey::find_program_address(&[b"daily_scores_roots", &epoch_day_bytes], &TXLINE_PROGRAM);
    require_keys_eq!(
        daily_scores_merkle_roots,
        expected_root,
        EdgeError::InvalidTxlineRoot
    );
    Ok(())
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
struct TxlineValidateStatArgs {
    ts: i64,
    fixture_summary: TxlineScoresBatchSummary,
    fixture_proof: Vec<TxlineProofNode>,
    main_tree_proof: Vec<TxlineProofNode>,
    predicate: TxlineTraderPredicate,
    stat_a: TxlineStatTerm,
    stat_b: Option<TxlineStatTerm>,
    op: Option<TxlineBinaryExpression>,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
struct TxlineScoresBatchSummary {
    fixture_id: i64,
    update_stats: TxlineScoresUpdateStats,
    events_sub_tree_root: [u8; 32],
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
struct TxlineScoresUpdateStats {
    update_count: i32,
    min_timestamp: i64,
    max_timestamp: i64,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
struct TxlineProofNode {
    hash: [u8; 32],
    is_right_sibling: bool,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
struct TxlineTraderPredicate {
    threshold: i32,
    comparison: TxlineComparison,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
enum TxlineComparison {
    GreaterThan,
    LessThan,
    EqualTo,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
struct TxlineStatTerm {
    stat_to_prove: TxlineScoreStat,
    event_stat_root: [u8; 32],
    stat_proof: Vec<TxlineProofNode>,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
struct TxlineScoreStat {
    key: u32,
    value: i32,
    period: i32,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
enum TxlineBinaryExpression {
    Add,
    Subtract,
}

fn lock_confidence(profile: &mut Account<Profile>, confidence: u16) -> Result<()> {
    require!(
        profile.available_confidence >= confidence,
        EdgeError::InsufficientConfidence
    );
    profile.available_confidence -= confidence;
    profile.locked_confidence = profile
        .locked_confidence
        .checked_add(confidence)
        .ok_or(EdgeError::MathOverflow)?;
    Ok(())
}

fn release_confidence(profile: &mut Account<Profile>, confidence: u16) -> Result<()> {
    profile.locked_confidence = profile
        .locked_confidence
        .checked_sub(confidence)
        .ok_or(EdgeError::MathOverflow)?;
    profile.available_confidence = profile
        .available_confidence
        .checked_add(confidence)
        .ok_or(EdgeError::MathOverflow)?;
    Ok(())
}

fn initialize_prediction(
    prediction: &mut Account<Prediction>,
    owner: Pubkey,
    challenge: Pubkey,
    commitment: [u8; 32],
    confidence: u16,
    bump: u8,
) {
    prediction.owner = owner;
    prediction.challenge = challenge;
    prediction.commitment = commitment;
    prediction.confidence = confidence;
    prediction.status = PredictionStatus::Committed;
    prediction.created_at = Clock::get().map(|c| c.unix_timestamp).unwrap_or_default();
    prediction.bump = bump;
}

fn apply_prediction(
    profile: &mut Account<Profile>,
    prediction: &Account<Prediction>,
) -> Result<()> {
    release_confidence(profile, prediction.confidence)?;
    let delta = i64::from(prediction.confidence);
    if prediction.correct {
        profile.reputation = profile
            .reputation
            .checked_add(delta)
            .ok_or(EdgeError::MathOverflow)?;
        profile.hits += 1;
    } else {
        profile.reputation = profile
            .reputation
            .checked_sub(delta)
            .ok_or(EdgeError::MathOverflow)?;
        profile.misses += 1;
    }
    Ok(())
}

pub fn commitment_hash(
    program_id: &Pubkey,
    challenge: &Pubkey,
    owner: &Pubkey,
    choice: bool,
    confidence: u16,
    salt: &[u8; 32],
) -> [u8; 32] {
    anchor_lang::solana_program::hash::hashv(&[
        DOMAIN,
        program_id.as_ref(),
        challenge.as_ref(),
        owner.as_ref(),
        &[u8::from(choice)],
        &confidence.to_le_bytes(),
        salt,
    ])
    .to_bytes()
}

#[derive(Accounts)]
pub struct InitializeConfig<'info> {
    #[account(init, payer = authority, space = 8 + Config::INIT_SPACE, seeds = [b"config"], bump)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct CreateProfile<'info> {
    #[account(init, payer = owner, space = 8 + Profile::INIT_SPACE, seeds = [b"profile", owner.key().as_ref()], bump)]
    pub profile: Account<'info, Profile>,
    #[account(mut)]
    pub owner: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(fixture_id: u64)]
pub struct RegisterFixture<'info> {
    #[account(seeds = [b"config"], bump = config.bump, has_one = authority)]
    pub config: Account<'info, Config>,
    #[account(init_if_needed, payer = authority, space = 8 + Fixture::INIT_SPACE, seeds = [b"fixture".as_ref(), fixture_id.to_le_bytes().as_ref()], bump)]
    pub fixture: Account<'info, Fixture>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(nonce: u64)]
pub struct CreateChallenge<'info> {
    #[account(mut)]
    pub challenger: Signer<'info>,
    /// CHECK: The invited wallet is stored and must sign acceptance.
    pub invitee: UncheckedAccount<'info>,
    pub fixture: Account<'info, Fixture>,
    #[account(mut, seeds = [b"profile", challenger.key().as_ref()], bump = challenger_profile.bump, constraint = challenger_profile.owner == challenger.key() @ EdgeError::ProfileOwnerMismatch)]
    pub challenger_profile: Account<'info, Profile>,
    #[account(init, payer = challenger, space = 8 + Challenge::INIT_SPACE, seeds = [b"challenge", challenger.key().as_ref(), &nonce.to_le_bytes()], bump)]
    pub challenge: Account<'info, Challenge>,
    #[account(init, payer = challenger, space = 8 + Prediction::INIT_SPACE, seeds = [b"prediction", challenge.key().as_ref(), challenger.key().as_ref()], bump)]
    pub prediction: Account<'info, Prediction>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct AcceptChallenge<'info> {
    #[account(mut)]
    pub invitee: Signer<'info>,
    #[account(mut, has_one = invitee)]
    pub challenge: Account<'info, Challenge>,
    #[account(mut, seeds = [b"profile", invitee.key().as_ref()], bump = invitee_profile.bump, constraint = invitee_profile.owner == invitee.key() @ EdgeError::ProfileOwnerMismatch)]
    pub invitee_profile: Account<'info, Profile>,
    #[account(init, payer = invitee, space = 8 + Prediction::INIT_SPACE, seeds = [b"prediction", challenge.key().as_ref(), invitee.key().as_ref()], bump)]
    pub prediction: Account<'info, Prediction>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct RevealPrediction<'info> {
    pub owner: Signer<'info>,
    pub challenge: Account<'info, Challenge>,
    #[account(mut, seeds = [b"prediction", challenge.key().as_ref(), owner.key().as_ref()], bump = prediction.bump, has_one = owner, has_one = challenge)]
    pub prediction: Account<'info, Prediction>,
}

#[derive(Accounts)]
pub struct MarkRevealed<'info> {
    #[account(mut, has_one = challenger_prediction, has_one = invitee_prediction)]
    pub challenge: Account<'info, Challenge>,
    pub challenger_prediction: Account<'info, Prediction>,
    pub invitee_prediction: Account<'info, Prediction>,
}

#[derive(Accounts)]
pub struct SettlePrediction<'info> {
    #[account(mut, has_one = fixture)]
    pub challenge: Account<'info, Challenge>,
    pub fixture: Account<'info, Fixture>,
    #[account(mut, has_one = challenge)]
    pub prediction: Account<'info, Prediction>,
    /// CHECK: Fixed to the TxLINE program and checked executable.
    pub txline_program: UncheckedAccount<'info>,
    /// CHECK: TxLINE validates this root PDA during CPI.
    pub daily_scores_merkle_roots: UncheckedAccount<'info>,
}

#[derive(Accounts)]
pub struct VerifyTxline<'info> {
    /// CHECK: Fixed to the TxLINE program and checked executable.
    pub txline_program: UncheckedAccount<'info>,
    /// CHECK: TxLINE validates this root PDA during CPI.
    pub daily_scores_merkle_roots: UncheckedAccount<'info>,
}

#[derive(Accounts)]
pub struct FinalizeChallenge<'info> {
    #[account(mut, has_one = challenger, has_one = invitee, has_one = challenger_prediction, has_one = invitee_prediction)]
    pub challenge: Account<'info, Challenge>,
    /// CHECK: Keys are constrained by the challenge and profiles.
    pub challenger: UncheckedAccount<'info>,
    /// CHECK: Keys are constrained by the challenge and profiles.
    pub invitee: UncheckedAccount<'info>,
    pub challenger_prediction: Account<'info, Prediction>,
    pub invitee_prediction: Account<'info, Prediction>,
    #[account(mut, seeds = [b"profile", challenger.key().as_ref()], bump = challenger_profile.bump, constraint = challenger_profile.owner == challenger.key() @ EdgeError::ProfileOwnerMismatch)]
    pub challenger_profile: Account<'info, Profile>,
    #[account(mut, seeds = [b"profile", invitee.key().as_ref()], bump = invitee_profile.bump, constraint = invitee_profile.owner == invitee.key() @ EdgeError::ProfileOwnerMismatch)]
    pub invitee_profile: Account<'info, Profile>,
}

#[derive(Accounts)]
pub struct CancelChallenge<'info> {
    #[account(mut)]
    pub challenger: Signer<'info>,
    #[account(mut, close = challenger, has_one = challenger, constraint = challenge.challenger_prediction == prediction.key() @ EdgeError::PredictionMismatch)]
    pub challenge: Account<'info, Challenge>,
    #[account(mut, close = challenger, address = challenge.challenger_prediction)]
    pub prediction: Account<'info, Prediction>,
    #[account(mut, seeds = [b"profile", challenger.key().as_ref()], bump = challenger_profile.bump, constraint = challenger_profile.owner == challenger.key() @ EdgeError::ProfileOwnerMismatch)]
    pub challenger_profile: Account<'info, Profile>,
}

#[derive(Accounts)]
pub struct ExpireOpenChallenge<'info> {
    #[account(mut, has_one = challenger, has_one = challenger_prediction)]
    pub challenge: Account<'info, Challenge>,
    /// CHECK: Constrained by challenge and profile PDA.
    pub challenger: UncheckedAccount<'info>,
    #[account(address = challenge.challenger_prediction)]
    pub challenger_prediction: Account<'info, Prediction>,
    #[account(mut, seeds = [b"profile", challenger.key().as_ref()], bump = challenger_profile.bump, constraint = challenger_profile.owner == challenger.key() @ EdgeError::ProfileOwnerMismatch)]
    pub challenger_profile: Account<'info, Profile>,
}

#[derive(Accounts)]
pub struct ExpireCommittedChallenge<'info> {
    #[account(mut, has_one = challenger, has_one = invitee, has_one = challenger_prediction, has_one = invitee_prediction)]
    pub challenge: Account<'info, Challenge>,
    /// CHECK: Constrained by challenge and profile PDA.
    pub challenger: UncheckedAccount<'info>,
    /// CHECK: Constrained by challenge and profile PDA.
    pub invitee: UncheckedAccount<'info>,
    pub challenger_prediction: Account<'info, Prediction>,
    pub invitee_prediction: Account<'info, Prediction>,
    #[account(mut, seeds = [b"profile", challenger.key().as_ref()], bump = challenger_profile.bump, constraint = challenger_profile.owner == challenger.key() @ EdgeError::ProfileOwnerMismatch)]
    pub challenger_profile: Account<'info, Profile>,
    #[account(mut, seeds = [b"profile", invitee.key().as_ref()], bump = invitee_profile.bump, constraint = invitee_profile.owner == invitee.key() @ EdgeError::ProfileOwnerMismatch)]
    pub invitee_profile: Account<'info, Profile>,
}

#[account]
#[derive(InitSpace)]
pub struct Config {
    pub authority: Pubkey,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Profile {
    pub owner: Pubkey,
    pub reputation: i64,
    pub available_confidence: u16,
    pub locked_confidence: u16,
    pub challenges: u32,
    pub wins: u32,
    pub losses: u32,
    pub draws: u32,
    pub hits: u32,
    pub misses: u32,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Fixture {
    pub fixture_id: u64,
    #[max_len(32)]
    pub participant_one_team: String,
    #[max_len(32)]
    pub participant_two_team: String,
    pub kickoff: i64,
    pub status: FixtureStatus,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Challenge {
    pub fixture: Pubkey,
    pub fixture_id: u64,
    pub challenger: Pubkey,
    pub invitee: Pubkey,
    pub challenger_prediction: Pubkey,
    pub invitee_prediction: Pubkey,
    pub team: u8,
    pub kickoff: i64,
    pub nonce: u64,
    pub status: ChallengeStatus,
    pub result: ChallengeResult,
    pub finalized_at: i64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Prediction {
    pub owner: Pubkey,
    pub challenge: Pubkey,
    pub commitment: [u8; 32],
    pub confidence: u16,
    pub choice: bool,
    pub salt: [u8; 32],
    pub status: PredictionStatus,
    pub correct: bool,
    pub proven_value: i32,
    pub created_at: i64,
    pub revealed_at: i64,
    pub settled_at: i64,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum FixtureStatus {
    Scheduled,
    Live,
    Finished,
    Void,
}
impl Default for FixtureStatus {
    fn default() -> Self {
        Self::Scheduled
    }
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum ChallengeStatus {
    Open,
    Committed,
    Revealed,
    Settling,
    Finalized,
    Cancelled,
    Expired,
}
impl Default for ChallengeStatus {
    fn default() -> Self {
        Self::Open
    }
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum ChallengeResult {
    Pending,
    ChallengerWon,
    InviteeWon,
    Draw,
}
impl Default for ChallengeResult {
    fn default() -> Self {
        Self::Pending
    }
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum PredictionStatus {
    Committed,
    Revealed,
    Settled,
}
impl Default for PredictionStatus {
    fn default() -> Self {
        Self::Committed
    }
}

#[error_code]
pub enum EdgeError {
    #[msg("You cannot challenge your own wallet")]
    SelfChallenge,
    #[msg("Only confidence values 25, 50, 75, and 100 are allowed")]
    InvalidConfidence,
    #[msg("Not enough confidence is available")]
    InsufficientConfidence,
    #[msg("The selected team is invalid")]
    InvalidTeam,
    #[msg("This challenge is closed")]
    ChallengeClosed,
    #[msg("This wallet was not invited")]
    WrongInvitee,
    #[msg("The challenge is not in the required state")]
    InvalidChallengeState,
    #[msg("The reveal deadline has passed")]
    RevealClosed,
    #[msg("This prediction was already revealed")]
    AlreadyRevealed,
    #[msg("The reveal does not match the on-chain commitment")]
    InvalidReveal,
    #[msg("Both participants must reveal first")]
    BothRevealsRequired,
    #[msg("The match has not started")]
    MatchNotStarted,
    #[msg("The prediction has not been revealed")]
    PredictionNotRevealed,
    #[msg("The TxLINE program is invalid")]
    InvalidTxlineProgram,
    #[msg("TxLINE returned no verification result")]
    MissingTxlineReturnData,
    #[msg("TxLINE return data is invalid")]
    InvalidTxlineReturnData,
    #[msg("Both predictions must be settled")]
    BothSettlementsRequired,
    #[msg("This challenge cannot be cancelled")]
    CannotCancel,
    #[msg("Arithmetic overflow")]
    MathOverflow,
    #[msg("Team names are limited to 32 bytes")]
    TeamNameTooLong,
    #[msg("Kickoff must be in the future")]
    InvalidKickoff,
    #[msg("The profile does not belong to this wallet")]
    ProfileOwnerMismatch,
    #[msg("The prediction does not belong to this challenge")]
    PredictionMismatch,
    #[msg("The challenge has not reached kickoff")]
    ChallengeNotExpired,
    #[msg("Both reveals are ready; mark the challenge revealed instead")]
    BothRevealsReady,
    #[msg("The fixture ID is invalid")]
    InvalidFixture,
    #[msg("The registered fixture metadata does not match")]
    FixtureMismatch,
    #[msg("The TxLINE instruction is not validate_stat data")]
    InvalidTxlineInstruction,
    #[msg("The TxLINE proof is for a different fixture")]
    TxlineFixtureMismatch,
    #[msg("The TxLINE proof is for a different team statistic")]
    TxlineStatMismatch,
    #[msg("The TxLINE proof is not for the full-match period")]
    TxlinePeriodMismatch,
    #[msg("The TxLINE predicate must be a single score stat greater than zero")]
    TxlinePredicateMismatch,
    #[msg("The TxLINE daily root does not match the proof timestamp")]
    InvalidTxlineRoot,
}

#[cfg(test)]
mod tests {
    use super::*;

    const TEST_TS: i64 = 1_780_595_704_552;

    fn txline_args() -> TxlineValidateStatArgs {
        TxlineValidateStatArgs {
            ts: TEST_TS,
            fixture_summary: TxlineScoresBatchSummary {
                fixture_id: 17_952_170,
                update_stats: TxlineScoresUpdateStats {
                    update_count: 20,
                    min_timestamp: TEST_TS,
                    max_timestamp: TEST_TS + 60_000,
                },
                events_sub_tree_root: [5; 32],
            },
            fixture_proof: vec![TxlineProofNode {
                hash: [6; 32],
                is_right_sibling: true,
            }],
            main_tree_proof: vec![TxlineProofNode {
                hash: [7; 32],
                is_right_sibling: false,
            }],
            predicate: TxlineTraderPredicate {
                threshold: 0,
                comparison: TxlineComparison::GreaterThan,
            },
            stat_a: TxlineStatTerm {
                stat_to_prove: TxlineScoreStat {
                    key: 1,
                    value: 1,
                    period: FULL_MATCH_PERIOD,
                },
                event_stat_root: [8; 32],
                stat_proof: vec![],
            },
            stat_b: None,
            op: None,
        }
    }

    fn txline_data(args: &TxlineValidateStatArgs) -> Vec<u8> {
        let mut data = TXLINE_VALIDATE_STAT_DISCRIMINATOR.to_vec();
        data.extend(args.try_to_vec().unwrap());
        data
    }

    fn root_for(ts: i64) -> Pubkey {
        let day = (ts / MILLISECONDS_PER_DAY) as u16;
        Pubkey::find_program_address(
            &[b"daily_scores_roots", &day.to_le_bytes()],
            &TXLINE_PROGRAM,
        )
        .0
    }

    #[test]
    fn commitment_is_domain_separated_and_stable() {
        let challenge = Pubkey::new_from_array([2; 32]);
        let owner = Pubkey::new_from_array([3; 32]);
        let salt = [4; 32];
        let a = commitment_hash(&crate::ID, &challenge, &owner, true, 75, &salt);
        let b = commitment_hash(&crate::ID, &challenge, &owner, false, 75, &salt);
        assert_ne!(a, b);
        assert_eq!(
            a,
            commitment_hash(&crate::ID, &challenge, &owner, true, 75, &salt)
        );
        assert_eq!(
            a,
            [
                0x95, 0x0b, 0x2c, 0xa0, 0x41, 0xd3, 0xec, 0xad, 0xf1, 0x23, 0x66, 0xbe, 0xd7, 0xe7,
                0xfb, 0x2e, 0x5d, 0x2a, 0x83, 0x96, 0x2d, 0x69, 0x07, 0x87, 0x53, 0xaa, 0x92, 0x46,
                0xa0, 0xaa, 0xe8, 0x06
            ],
        );
    }

    #[test]
    fn confidence_options_are_enforced() {
        assert!(validate_confidence(25).is_ok());
        assert!(validate_confidence(100).is_ok());
        assert!(validate_confidence(10).is_err());
    }

    #[test]
    fn txline_binding_accepts_only_the_challenge_proposition() {
        let args = txline_args();
        assert!(
            validate_txline_binding(17_952_170, 0, root_for(args.ts), &txline_data(&args),).is_ok()
        );
    }

    #[test]
    fn txline_binding_rejects_mutated_fields() {
        let base = txline_args();
        let root = root_for(base.ts);

        assert!(validate_txline_binding(99, 0, root, &txline_data(&base)).is_err());
        assert!(validate_txline_binding(17_952_170, 1, root, &txline_data(&base)).is_err());
        assert!(
            validate_txline_binding(17_952_170, 0, Pubkey::new_unique(), &txline_data(&base),)
                .is_err()
        );

        let mut period = base.clone();
        period.stat_a.stat_to_prove.period = 1;
        assert!(validate_txline_binding(17_952_170, 0, root, &txline_data(&period)).is_err());

        let mut threshold = base.clone();
        threshold.predicate.threshold = 5;
        assert!(validate_txline_binding(17_952_170, 0, root, &txline_data(&threshold)).is_err());

        let mut comparison = base.clone();
        comparison.predicate.comparison = TxlineComparison::EqualTo;
        assert!(validate_txline_binding(17_952_170, 0, root, &txline_data(&comparison)).is_err());

        let mut binary = base.clone();
        binary.stat_b = Some(binary.stat_a.clone());
        binary.op = Some(TxlineBinaryExpression::Add);
        assert!(validate_txline_binding(17_952_170, 0, root, &txline_data(&binary)).is_err());

        let mut discriminator = txline_data(&base);
        discriminator[0] ^= 1;
        assert!(validate_txline_binding(17_952_170, 0, root, &discriminator).is_err());
    }
}
