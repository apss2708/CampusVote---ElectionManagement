/**
 * Seeds a fresh CampusVote database with demo data so a brand-new
 * deployment is immediately explorable:
 *
 *   - admin user            (from ADMIN_* env vars, created on first boot)
 *   - one campus district
 *   - one ACTIVE election with 5 candidates
 *   - 100 students
 *   - 5 approved voters     (stu0001..stu0005@krmangalam.edu / Vote@1234)
 *
 * The script is idempotent: existing rows are left untouched, so it is
 * safe to run more than once.
 *
 * Usage:   npm run db:seed
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });

const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { initializeDatabases, sequelize, closeDatabases } = require('./index.js');
const { District, Election, Candidate, Student, Voter, AdminUser } = require('../models/index.js');

const DEMO_ELECTION = {
    name: 'KRMU Student Council Elections 2026',
    description: 'Annual student council elections for K.R. Mangalam University.',
    election_type: 'INSTITUTIONAL',
    status: 'ACTIVE',
};

const CANDIDATES = [
    {
        full_name: 'Arjun Sharma',
        party_name: 'Student Unity Party',
        party_symbol: 'Blue',
        position_title: 'President',
        biography: 'Final year CSE student focused on campus infrastructure.',
    },
    {
        full_name: 'Priya Singh',
        party_name: 'Progressive Student Front',
        party_symbol: 'Green',
        position_title: 'Vice President',
        biography: 'ECE student advocating for sustainability and green campus policy.',
    },
    {
        full_name: 'Amit Patel',
        party_name: 'Independent',
        party_symbol: 'Yellow',
        position_title: 'General Secretary',
        biography: 'Mechanical engineering student focused on lab facilities.',
    },
    {
        full_name: 'Sneha Gupta',
        party_name: 'Student Unity Party',
        party_symbol: 'Blue',
        position_title: 'Treasurer',
        biography: 'Commerce student promoting transparent student budgeting.',
    },
    {
        full_name: 'Rahul Verma',
        party_name: 'Independent',
        party_symbol: 'Orange',
        position_title: 'Cultural Secretary',
        biography: 'Hosteller building a stronger campus community.',
    },
];

const STUDENT_NAMES = [
    'Arjun Sharma', 'Priya Singh', 'Amit Patel', 'Sneha Gupta', 'Rahul Verma',
    'Ananya Iyer', 'Vikram Joshi', 'Kavita Reddy', 'Rohan Mishra', 'Ishani Das',
    'Manish Kumar', 'Deepika Rao', 'Sahil Khan', 'Tanya Bajaj', 'Vivek Chopra',
    'Divya Chauhan', 'Siddharth Patil', 'Riya Malik', 'Akash Nair', 'Shruti Saxena',
];
const DEPARTMENTS = ['CS', 'EE', 'ME', 'CE', 'MATH', 'PHYS'];
const COURSES = ['B.Tech', 'M.Tech', 'Ph.D'];
const PROGRAMS = ['Regular', 'Distance', 'Executive'];

const DEMO_VOTER_PASSWORD = 'Vote@1234';
const DEMO_VOTERS = [
    { roll: 'STU0001', name: 'Arjun Sharma', section: 'A', className: 'CSE-A' },
    { roll: 'STU0002', name: 'Priya Singh', section: 'B', className: 'ECE-B' },
    { roll: 'STU0003', name: 'Amit Patel', section: 'A', className: 'ME-A' },
    { roll: 'STU0004', name: 'Sneha Gupta', section: 'C', className: 'CE-C' },
    { roll: 'STU0005', name: 'Rahul Verma', section: 'B', className: 'CSE-B' },
];

const seeded = { district: false, election: false, candidates: 0, students: 0, voters: 0 };

async function ensureDistrict(adminId) {
    const existing = await District.findOne();
    if (existing) return existing;

    const district = await District.create({
        name: 'K.R. Mangalam University Campus',
        state: 'Uttar Pradesh',
        country: 'India',
        population: 12000,
    });
    seeded.district = true;
    console.log(`✅ Created district '${district.name}'`);
    return district;
}

async function ensureElection(adminId) {
    const existing = await Election.findOne({ where: { name: DEMO_ELECTION.name } });
    if (existing) return existing;

    const now = new Date();
    const election = await Election.create({
        ...DEMO_ELECTION,
        start_date: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000),
        end_date: new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000),
        created_by_admin_id: adminId || null,
        eligibility_rules: { minAcademicYear: 1 },
    });
    seeded.election = true;
    console.log(`✅ Created election '${election.name}'`);
    return election;
}

async function ensureCandidates(election, district) {
    for (const candidate of CANDIDATES) {
        const existing = await Candidate.findOne({
            where: { election_id: election.election_id, full_name: candidate.full_name },
        });
        if (existing) continue;

        await Candidate.create({
            ...candidate,
            election_id: election.election_id,
            district_id: district.district_id,
            votes_received: 0,
            status: 'active',
            runoff_status: 'active',
        });
        seeded.candidates += 1;
    }
    if (seeded.candidates) console.log(`✅ Created ${seeded.candidates} candidates`);
}

async function ensureStudents(adminId) {
    const count = await Student.count();
    if (count > 0) {
        console.log(`ℹ️  Students already present (${count}), skipping`);
        return;
    }

    const rows = [];
    for (let i = 1; i <= 100; i += 1) {
        const name = `${STUDENT_NAMES[(i - 1) % STUDENT_NAMES.length]} ${i}`;
        rows.push({
            roll_number: `STU${String(i).padStart(4, '0')}`,
            name,
            department: DEPARTMENTS[(i - 1) % DEPARTMENTS.length],
            course: COURSES[(i - 1) % COURSES.length],
            program: PROGRAMS[(i - 1) % PROGRAMS.length],
            section: String.fromCharCode(65 + ((i - 1) % 3)),
            class_name: `${DEPARTMENTS[(i - 1) % DEPARTMENTS.length]}-${String.fromCharCode(65 + ((i - 1) % 3))}`,
            academic_year: 2024,
            semester: ((i - 1) % 8) + 1,
            admin_id: adminId || null,
        });
    }

    await Student.bulkCreate(rows);
    seeded.students = rows.length;
    console.log(`✅ Created ${seeded.students} students`);
}

async function ensureVoters(district, adminId) {
    const count = await Voter.count();
    if (count > 0) {
        console.log(`ℹ️  Voters already present (${count}), skipping`);
        return;
    }

    const passwordHash = await bcrypt.hash(DEMO_VOTER_PASSWORD, 12);
    const rows = DEMO_VOTERS.map((voter, index) => ({
        roll_number: voter.roll,
        email: `${voter.roll.toLowerCase()}@krmangalam.edu`,
        password: passwordHash,
        full_name: voter.name,
        aadhar_number: `10000000000${index + 1}`,
        biometric_hash: crypto.createHash('sha256').update(`campusvote-${voter.roll}`).digest('hex'),
        district_id: district.district_id,
        admin_id: adminId || null,
        status: 'active',
        has_voted: false,
        is_approved: true,
        is_biometric_registered: true,
        aadhaar_verified: true,
        registration_date: new Date(),
        section: voter.section,
        class_name: voter.className,
        academic_year: 2024,
    }));

    await Voter.bulkCreate(rows);
    seeded.voters = rows.length;
    console.log(`✅ Created ${seeded.voters} demo voters (${DEMO_VOTER_PASSWORD})`);
}

async function main() {
    console.log('🌱 Seeding CampusVote demo data...');

    await initializeDatabases();

    const admin = await AdminUser.findOne({
        order: [['created_at', 'ASC']],
    });

    const district = await ensureDistrict(admin?.admin_id || null);
    const election = await ensureElection(admin?.admin_id || null);
    await ensureCandidates(election, district);
    await ensureStudents(admin?.admin_id || null);
    await ensureVoters(district, admin?.admin_id || null);

    console.log('');
    console.log('🎉 Seed complete');
    console.log(`   District : ${district.name}`);
    console.log(`   Election : ${election.name} (${election.status})`);
    console.log(`   Students : ${seeded.students || await Student.count()}`);
    console.log(`   Voters   : ${seeded.voters || await Voter.count()}`);
    console.log(`   Admin    : ${process.env.ADMIN_USERNAME || 'admin'} / ${process.env.ADMIN_PASSWORD || 'admin123'}`);
    console.log(`   Voter    : stu0001@krmangalam.edu / ${DEMO_VOTER_PASSWORD}`);
}

main()
    .catch((error) => {
        console.error('❌ Seed failed:', error.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        try {
            await sequelize.close();
        } catch {
            /* already closed */
        }
        try {
            await closeDatabases();
        } catch {
            /* mongo/redis may not have been opened */
        }
        process.exit();
    });
