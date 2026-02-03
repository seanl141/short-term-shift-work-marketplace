import { initializeApp } from "firebase-admin/app";

initializeApp();

export { createShift } from "./shifts/createShift";
export { getShifts } from "./shifts/getShifts";
export { acceptShift } from "./shifts/acceptShift";
