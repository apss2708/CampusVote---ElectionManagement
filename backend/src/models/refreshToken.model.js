const { DataTypes } = require('sequelize');
const { sequelize } = require('../db/index.js');
const { withSchemaOption } = require('./schemaOption.js');

/**
 * RefreshToken — rotating refresh-token store.
 *
 * Only SHA-256(token) is stored. Tokens form a family per login:
 * rotation revokes the presented token (recording its replacement)
 * and issues a successor in the same family. Presenting an already
 * rotated/revoked token is treated as theft and revokes the family.
 */
const RefreshToken = sequelize.define('refresh_tokens', {
    token_hash: {
        type: DataTypes.STRING(64),
        primaryKey: true,
        comment: 'SHA-256 hex of the opaque refresh token',
    },
    family_id: {
        type: DataTypes.UUID,
        allowNull: false,
    },
    subject_type: {
        type: DataTypes.ENUM('voter', 'admin'),
        allowNull: false,
    },
    subject_id: {
        type: DataTypes.UUID,
        allowNull: false,
    },
    expires_at: {
        type: DataTypes.DATE,
        allowNull: false,
    },
    revoked_at: {
        type: DataTypes.DATE,
        allowNull: true,
    },
    replaced_by_hash: {
        type: DataTypes.STRING(64),
        allowNull: true,
    },
    created_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
    },
}, withSchemaOption('refresh_tokens', {
    timestamps: false,
    indexes: [
        { fields: ['family_id'] },
        { fields: ['subject_type', 'subject_id'] },
        { fields: ['expires_at'] },
    ],
}));

module.exports = RefreshToken;
