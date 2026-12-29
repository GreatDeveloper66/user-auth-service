import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

// How long to wait for MongoDB before giving up on this attempt. The driver's default (30 s)
// is longer than Mongoose's own 10 s query buffer, so requests used to die with
// "buffering timed out" instead of a clear error.
const CONNECT_TIMEOUT_MS = 5000;

let pending = null; // the attempt in progress, shared by every request that arrives meanwhile
let hasConnected = false;

const openConnection = async () => {
    const uri = process.env.MONGO_URI;
    if (!uri) {
        console.error('MongoDB not configured: set MONGO_URI.');
        return false;
    }
    try {
        // After a lost connection, close the old client so reconnecting doesn't leak it.
        if (hasConnected) await mongoose.disconnect();
        const conn = await mongoose.connect(uri, { serverSelectionTimeoutMS: CONNECT_TIMEOUT_MS });
        hasConnected = true;
        console.log(`MongoDB Connected: ${conn.connection.host}`);
        return true;
    } catch (error) {
        console.error(`MongoDB connection failed: ${error.message}`);
        return false;
    }
};

// Connects if needed. Returns true if connected, false otherwise; never throws.
// Safe to call on every request: it returns at once when connected, and a failed attempt
// is retried by the next call, so the service recovers without a redeploy.
// Never log the URI itself: it contains the password.
const connectDB = async () => {
    if (mongoose.connection.readyState === mongoose.ConnectionStates.connected) return true;
    if (!pending) {
        pending = openConnection().finally(() => {
            pending = null;
        });
    }
    return pending;
};

// Asks the database for a reply instead of trusting the last known connection state.
export const isDatabaseReachable = async () => {
    if (!(await connectDB())) return false;
    try {
        await mongoose.connection.db.admin().ping();
        return true;
    } catch (error) {
        console.error(`MongoDB ping failed: ${error.message}`);
        return false;
    }
};

export default connectDB;
