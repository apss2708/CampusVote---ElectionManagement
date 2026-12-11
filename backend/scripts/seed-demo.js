/**
 * CampusVote Demo Data Seeder
 * Creates a complete demo election for testing.
 * Run: node scripts/seed-demo.js
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

// Force PostgreSQL mode (override any cached env from running backend process)
process.env.USE_SQLITE = 'false';
process.env.POSTGRES_HOST = 'localhost';
process.env.POSTGRES_PORT = '5432';
process.env.POSTGRES_DB = 'election_db';
process.env.POSTGRES_USER = 'election_admin';
process.env.POSTGRES_PASSWORD = 'changeme_secure_password';

const { initializeDatabases, closeDatabases, sequelize } = require('../src/db/index.js');

async function seed() {
    try {
        await initializeDatabases();
        console.log('Database connected\n');

        const { AdminUser, Voter, Election, Candidate } = require('../src/models/index.js');

        // 1. Create District
        console.log('Creating district...');
        let [districtRow] = await sequelize.query(
            `SELECT district_id, name FROM districts WHERE name = :name`,
            { replacements: { name: 'K.R. Mangalam University' }, type: sequelize.QueryTypes.SELECT }
        );
        if (!districtRow) {
            await sequelize.query(
                `INSERT INTO districts (district_id, name, state, country, population, created_at, updated_at)
                 VALUES (uuid_generate_v4(), :name, :state, :country, :population, NOW(), NOW())`,
                {
                    replacements: {
                        name: 'K.R. Mangalam University',
                        state: 'Haryana',
                        country: 'India',
                        population: 5000,
                    },
                    type: sequelize.QueryTypes.INSERT,
                }
            );
            [districtRow] = await sequelize.query(
                `SELECT district_id, name FROM districts WHERE name = :name`,
                { replacements: { name: 'K.R. Mangalam University' }, type: sequelize.QueryTypes.SELECT }
            );
        }
        const districtId = districtRow.district_id;
        console.log('   District: ' + districtRow.name + ' (' + districtId + ')\n');

        // 2. Get or create admin
        console.log('Setting up admin...');
        let admin = await AdminUser.findOne({ where: { username: 'admin' } });
        if (!admin) {
            const passwordHash = await bcrypt.hash('admin123', 12);
            admin = await AdminUser.create({
                username: 'admin',
                email: 'admin@election.local',
                password_hash: passwordHash,
                role: 'SUPER_ADMIN',
                district_id: districtId,
                is_active: true,
            });
        }
        const adminId = admin.admin_id;
        console.log('   Admin: ' + admin.username + ' (' + adminId + ')\n');

        // 3. Create Students
        console.log('Creating students...');
        const students = [
            { roll_number: 'STU0001', name: 'Arjun Sharma', department: 'Computer Science', course: 'B.Tech', program: 'Regular', section: 'A', class_name: 'CSE-A', academic_year: 2024, semester: 4 },
            { roll_number: 'STU0002', name: 'Priya Singh', department: 'Electronics', course: 'B.Tech', program: 'Regular', section: 'B', class_name: 'ECE-B', academic_year: 2024, semester: 4 },
            { roll_number: 'STU0003', name: 'Amit Patel', department: 'Mechanical', course: 'B.Tech', program: 'Regular', section: 'A', class_name: 'ME-A', academic_year: 2023, semester: 6 },
            { roll_number: 'STU0004', name: 'Sneha Gupta', department: 'Computer Science', course: 'M.Tech', program: 'Regular', section: 'A', class_name: 'CSE-M1', academic_year: 2025, semester: 2 },
            { roll_number: 'STU0005', name: 'Rahul Verma', department: 'Civil Engineering', course: 'B.Tech', program: 'Regular', section: 'C', class_name: 'CE-C', academic_year: 2024, semester: 4 },
        ];

        for (const s of students) {
            await sequelize.query(
                `INSERT INTO students (student_id, roll_number, name, department, course, program, section, class_name, academic_year, semester, admin_id, created_at, updated_at)
                 VALUES (uuid_generate_v4(), :roll_number, :name, :department, :course, :program, :section, :class_name, :academic_year, :semester, :admin_id, NOW(), NOW())
                 ON CONFLICT (roll_number) DO NOTHING`,
                {
                    replacements: { ...s, admin_id: adminId },
                    type: sequelize.QueryTypes.INSERT,
                }
            );
            console.log('   ' + s.name + ' (' + s.roll_number + ')');
        }
        console.log('');

        // 4. Create Voters
        console.log('Creating voters...');
        const voters = [];
        for (let i = 0; i < students.length; i++) {
            const s = students[i];
            const biometricHash = crypto.createHash('sha256').update('fingerprint_' + s.roll_number + '_demo').digest('hex');
            const aadhar = '10000000000' + (i + 1);
            const email = s.roll_number.toLowerCase() + '@krmangalam.edu';

            const voter = await Voter.create({
                roll_number: s.roll_number,
                email: email,
                password: await bcrypt.hash('Vote@1234', 12),
                aadhar_number: aadhar,
                full_name: s.name,
                biometric_hash: biometricHash,
                district_id: districtId,
                admin_id: adminId,
                status: 'active',
                is_approved: true,
                is_biometric_registered: true,
                aadhaar_verified: true,
                section: s.section,
                class_name: s.class_name,
                academic_year: s.academic_year,
                semester: s.semester,
            });
            voters.push(Object.assign({}, voter.toJSON(), { biometricHash: biometricHash, rollNumber: s.roll_number }));
            console.log('   ' + voter.full_name + ' (' + voter.roll_number + ')');
        }
        console.log('');

        // 5. Create Election
        console.log('Creating election...');
        const now = new Date();
        const startDate = new Date(now.getTime() - 3600000);
        const endDate = new Date(now.getTime() + 7 * 24 * 3600000);

        const election = await Election.create({
            name: 'KRMU Student Council Elections 2026',
            description: 'Annual student council elections for K.R. Mangalam University.',
            election_type: 'INSTITUTIONAL',
            start_date: startDate,
            end_date: endDate,
            status: 'PENDING',
            created_by_admin_id: adminId,
            eligibility_rules: { minAcademicYear: 1 },
        });
        console.log('   Election: ' + election.name + ' (' + election.election_id + ')\n');

        // 6. Create Candidates
        console.log('Creating candidates...');
        const candidateList = [
            { fullName: 'Arjun Sharma', partyName: 'Student Unity Party', partySymbol: 'Blue', position: 'President', bio: 'Final year CSE student focused on campus infrastructure.' },
            { fullName: 'Priya Singh', partyName: 'Progressive Student Front', partySymbol: 'Green', position: 'Vice President', bio: 'ECE student advocating for sustainability.' },
            { fullName: 'Amit Patel', partyName: 'Independent', partySymbol: 'Yellow', position: 'General Secretary', bio: 'Mechanical engineering student focused on lab facilities.' },
        ];

        const candidateRecords = [];
        for (const c of candidateList) {
            const candidate = await Candidate.create({
                election_id: election.election_id,
                full_name: c.fullName,
                party_name: c.partyName,
                party_symbol: c.partySymbol,
                district_id: districtId,
                position_title: c.position,
                biography: c.bio,
                status: 'active',
            });
            candidateRecords.push(candidate);
            console.log('   ' + c.fullName + ' - ' + c.position + ' (' + c.partyName + ')');
        }
        console.log('');

        // 7. Activate Election
        console.log('Activating election...');
        await election.update({ status: 'ACTIVE' });
        console.log('   Election status: ACTIVE\n');

        // Summary
        console.log('==========================================');
        console.log('SEEDING COMPLETE');
        console.log('==========================================');
        console.log('');
        console.log('District:    K.R. Mangalam University (' + districtId + ')');
        console.log('Admin:       admin / admin123');
        console.log('Election:    KRMU Student Council Elections 2026');
        console.log('   ID:          ' + election.election_id);
        console.log('   Status:      ACTIVE');
        console.log('   Ends:        ' + endDate.toISOString());
        console.log('');
        console.log('Voters (login with email / Vote@1234):');
        for (const v of voters) {
            console.log('   ' + v.full_name + ' | ' + v.email + ' | Biometric: ' + v.biometricHash.substring(0, 16) + '...');
        }
        console.log('');
        console.log('Candidates:');
        for (const c of candidateRecords) {
            console.log('   ' + c.full_name + ' | ' + c.position_title + ' | ' + c.party_name);
        }
        console.log('');
        console.log('Access:');
        console.log('   Frontend: http://localhost:3002/');
        console.log('   Voter:    http://localhost:3002/voter');
        console.log('   Admin:    http://localhost:3002/admin');
        console.log('   Results:  http://localhost:3002/results');
        console.log('   API:      http://localhost:3000/api/v1');
        console.log('');
        console.log('==========================================\n');

    } catch (error) {
        console.error('Seeding failed:', error.message);
        console.error(error.stack);
    } finally {
        await closeDatabases();
        process.exit(0);
    }
}

seed();