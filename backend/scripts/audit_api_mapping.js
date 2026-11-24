const fs = require('fs');
const path = require('path');

const servicesDir = path.resolve(__dirname, '../../frontend/src/services');
const routesDir = path.resolve(__dirname, '../routes');

// Read frontend service endpoints
const serviceFiles = fs.readdirSync(servicesDir).filter(f => f.endsWith('.js') && f !== 'api.js');
const frontendCalls = [];

const callRegex = /api\.(get|post|put|delete|patch)\(\s*[`'"]([^`'"]+)[`'"]/g;
const templateCallRegex = /api\.(get|post|put|delete|patch)\(\s*`([^`]+)`/g;

for (const file of serviceFiles) {
    const content = fs.readFileSync(path.join(servicesDir, file), 'utf8');
    let match;
    while ((match = callRegex.exec(content)) !== null) {
        frontendCalls.push({
            service: file,
            method: match[1].toUpperCase(),
            endpoint: match[2].split('?')[0]
        });
    }
    while ((match = templateCallRegex.exec(content)) !== null) {
        // Normalize template string like `/payroll/payslip/${id}` to `/payroll/payslip/:id`
        const normalized = match[2].split('?')[0].replace(/\$\{[^}]+\}/g, ':param');
        frontendCalls.push({
            service: file,
            method: match[1].toUpperCase(),
            endpoint: normalized
        });
    }
}

// Read backend routes
const routeFiles = fs.readdirSync(routesDir).filter(f => f.endsWith('.js'));
const backendRoutes = [];

const routeRegex = /router\.(get|post|put|delete|patch)\(\s*['"]([^'"]+)['"]/g;

for (const file of routeFiles) {
    const content = fs.readFileSync(path.join(routesDir, file), 'utf8');
    let match;
    const prefix = file === 'auth.js' ? '/auth' : (file === 'users.js' ? '/users' : '');
    while ((match = routeRegex.exec(content)) !== null) {
        backendRoutes.push({
            file,
            method: match[1].toUpperCase(),
            route: (prefix + match[2]).replace(/\\/g, '/')
        });
    }
}

console.log(`Found ${frontendCalls.length} frontend API calls across ${serviceFiles.length} services.`);
console.log(`Found ${backendRoutes.length} backend endpoints across ${routeFiles.length} route files.\n`);

function routeMatches(frontendPath, backendPath) {
    // Strip leading /api if present in frontend path
    let fPath = frontendPath.replace(/^\/api(\/v1)?/, '');
    let bPath = backendPath;

    const fParts = fPath.split('/').filter(Boolean);
    const bParts = bPath.split('/').filter(Boolean);

    if (fParts.length !== bParts.length) return false;

    for (let i = 0; i < fParts.length; i++) {
        if (bParts[i].startsWith(':') || fParts[i] === ':param') continue;
        if (fParts[i] !== bParts[i]) return false;
    }
    return true;
}

const unmatched = [];
for (const fc of frontendCalls) {
    const found = backendRoutes.find(br => br.method === fc.method && routeMatches(fc.endpoint, br.route));
    if (!found) {
        unmatched.push(fc);
    }
}

if (unmatched.length === 0) {
    console.log('✅ ALL FRONTEND API CALLS HAVE MATCHING BACKEND ENDPOINTS!');
} else {
    console.log(`⚠️ FOUND ${unmatched.length} POTENTIALLY UNMATCHED FRONTEND API CALLS:`);
    for (const u of unmatched) {
        console.log(`  [${u.method}] ${u.endpoint} (in ${u.service})`);
    }
}
