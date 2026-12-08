import { Schema } from "mongoose";

export const fixtureDetailsSchema = new Schema({
  opponent: { type: String, required: true },
  date: { type: Date, required: true },
  venue: { type: String, required: true },
}, { _id: false });
