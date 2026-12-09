import {defineConfig} from '@playwright/test';
const baseURL=`http://127.0.0.1:${process.env.SPORT360_DEMO_PORT || 4175}`;
export default defineConfig({testDir:'./demo-smoke',workers:1,timeout:180000,use:{baseURL,viewport:{width:1600,height:1100}},webServer:{command:'node scripts/demoServer.cjs',url:baseURL,reuseExistingServer:true},reporter:'list'});
