const { DataTypes } = require('sequelize');
const { sequelize } = require('../db/index.js');
const { withSchemaOption } = require('./schemaOption.js');

/**
 * Participation — the fact that a voter cast a ballot in an election.
 *
 * Deliberately separate from the ballot itself (see ballot.model.js):
 * this table knows WHO participated and WHEN, and nothing about the
 * choice. There is no foreign key (or shared identifier) from a
 * participation row to a ballot row, so the two cannot be joined.
 */
const Participation = sequelize.define('participations', {
    participation_id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
    },
    voter_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: {
            model: 'voters',
            key: 'voter_id',
        },
    },
    election_id: {
        type: DataTypes.UUID,
        allowNull: false,
        references: {
            model: 'elections',
            key: 'election_id',
        },
    },
    participated_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
    },
}, withSchemaOption('participations', {
    timestamps: false,
    indexes: [
        { fields: ['voter_id', 'election_id'], unique: true },
        { fields: ['election_id'] },
    ],
}));

module.exports = Participation;
