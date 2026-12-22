const { DataTypes } = require('sequelize');
const { sequelize } = require('../db/index.js');
const { withSchemaOption } = require('./schemaOption.js');

/**
 * Ballot — an anonymized cast ballot.
 *
 * Contains NO voter reference, NO terminal, NO precise timestamp (only
 * the calendar date), NO nonce and NO biometric material. The only way
 * to check a ballot exists is presenting the receipt token whose
 * SHA-256 is stored in receipt_hash; the token is a 256-bit random
 * value shown once to the voter, so the stored hash cannot be
 * brute-forced back to a voter/choice pair.
 */
const Ballot = sequelize.define('ballots', {
    ballot_id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
    },
    election_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: {
            model: 'elections',
            key: 'election_id',
        },
    },
    candidate_id: {
        type: DataTypes.UUID,
        allowNull: true,
        references: {
            model: 'candidates',
            key: 'candidate_id',
        },
    },
    ranking_payload: {
        type: DataTypes.JSON,
        allowNull: true,
    },
    receipt_hash: {
        type: DataTypes.STRING(64),
        allowNull: false,
        unique: true,
        comment: 'SHA-256 of the voter-held receipt token',
    },
    cast_date: {
        type: DataTypes.DATEONLY,
        allowNull: false,
        comment: 'Calendar date only — precise times would re-enable voter/ballot correlation',
    },
}, withSchemaOption('ballots', {
    timestamps: false,
    indexes: [
        { fields: ['election_id'] },
        { fields: ['election_id', 'candidate_id'] },
        { fields: ['receipt_hash'], unique: true },
    ],
}));

module.exports = Ballot;
