const voteService = require('../../services/voteService.js');
const reconciliationSaga = require('../../services/reconciliationSaga.service.js');
const { Participation, Ballot, VoteNonce, OutboxEvent, DeadLetterEvent } = require('../../models/index.js');

class VoteContextService {
    async castVote(payload) {
        return voteService.castVote(payload);
    }

    async verifyReceipt(receiptId) {
        return voteService.verifyReceipt(receiptId);
    }

    async getParticipation(where = {}, options = {}) {
        return Participation.findOne({ where, ...options });
    }

    async getBallotByReceiptHash(receiptHash, options = {}) {
        return Ballot.findOne({ where: { receipt_hash: receiptHash }, ...options });
    }

    async enqueueVoteSync(payload, transaction = null) {
        return reconciliationSaga.enqueueVoteSync(payload, transaction);
    }

    async getQueueDepth() {
        const [pendingOutbox, pendingDeadLetter] = await Promise.all([
            OutboxEvent.count({ where: { status: 'PENDING' } }),
            DeadLetterEvent.count({ where: { resolved: false } }),
        ]);
        return { pendingOutbox, pendingDeadLetter };
    }

    getModels() {
        return { Participation, Ballot, VoteNonce, OutboxEvent, DeadLetterEvent };
    }
}

module.exports = new VoteContextService();
