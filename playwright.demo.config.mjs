import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./demo-smoke',workers:1,timeout:180000,use:{baseURL:'http://127.0.0.1:4175',viewport:{width:1600,height:1100}},webServer:{command:'node scripts/demoServer.cjs',url:'http://127.0.0.1:4175',reuseExistingServer:true},reporter:'list'});
