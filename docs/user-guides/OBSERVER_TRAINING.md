# Observer Training Manual

## Election Observer Certification Program

Welcome to the Observer Training Program for the Secure Election Management System.

---

## Role & Responsibilities

### Election Observer Duties

✅ **DO:**
- Monitor voting patterns in real-time
- Report suspicious activities immediately
- Verify voter turnout statistics
- Document irregularities
- Maintain confidentiality

❌ **DON'T:**
- Interfere with voting
- Reveal voter choices
- Show political bias
- Share confidential data

---

## Dashboard Overview

### Key Metrics

1. **Voter Turnout** - Should increase steadily
2. **Vote Rate** - 50-100 votes/hour per terminal is normal
3. **District Distribution** - Should be proportional
4. **ML Fraud Alerts** - Investigate immediately

### Red Flags

⚠️ **Immediate Action Required:**
- > 200 votes/hour from single terminal
- Multiple fraud alerts from same location
- Terminal tampering detected
- Ledger anchor failures (only when FABRIC_ENABLED is set; otherwise the database tally is authoritative)

---

## Fraud Detection

### Common Patterns

**1. Ballot Stuffing**
- Very high vote rate
- Votes < 2 seconds apart
- Report immediately

**2. Double Voting**
- System blocks automatically
- Document in log

**3. Terminal Tampering**
- Unexpected shutdowns
- Tamper alerts
- Report to officials

---

## Reporting

### Critical Issues (Report Immediately)
- Terminal tampering
- Multiple fraud alerts (>3)
- Physical security breaches

### Incident Report Template
```
Observer: [Name]
Date: [YYYY-MM-DD]
Time: [HH:MM:SS]
Type: [Fraud/Technical/Other]
Description: [Details]
Evidence: [Screenshots]
Action Taken: [Response]
```

---

## Contact

**Hotline**: 1800-XXX-XXXX (24/7)  
**Email**: observer-reports@election-system.com

---

**Version:** 1.0  
**Last Updated:** February 2024
