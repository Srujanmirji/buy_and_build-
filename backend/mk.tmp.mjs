import pg from 'pg';
const c=new pg.Client({connectionString:process.env.DATABASE_PUBLIC_URL??process.env.DATABASE_URL,ssl:{rejectUnauthorized:false}});
await c.connect();
await c.query(`update identity.users set role='admin' where phone='+919845012345'`);
console.log('  promoted +919845012345 to admin (test only)');
await c.end();
