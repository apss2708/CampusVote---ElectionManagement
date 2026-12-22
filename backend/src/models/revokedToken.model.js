const { DataTypes } = require('sequelize');
const { sequelize } = require('../db/index.js');
const { withSchemaOption } = require('./schemaOption.js');

/**
 * RevokedToken — persistent logout revocation.
 *
 * Keyed by SHA-256(token) so the raw JWT is never stored. Rows expire
 * with the token itself (expires_at = JWT exp); a periodic cleanup can
 * delete expired rows. This replaces the previous in-memory Set, which
 * silently forgot every revocation on restart or with >1 instance.
 */
const RevokedToken = sequelize.define('revoked_tokens', {
    token_hash: {
        type: DataTypes.STRING(64),
        primaryKey: true,
        comment: 'SHA-256 hex of the revoked JWT',
    },
    expires_at: {
        type: DataTypes.DATE,
        allowNull: false,
    },
    created_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW,
    },
}, withSchemaOption('revoked_tokens', {
    timestamps: false,
    indexes: [
        { fields: ['expires_at'] },
    ],
}));

module.exports = RevokedToken;
