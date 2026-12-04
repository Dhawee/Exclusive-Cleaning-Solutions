import { Router } from "express";
import {
  createPublicBooking,
  getPublicAvailability,
  getPublicEstimator,
  getPublicServices,
  submitPublicContact,
  submitPublicQuote,
} from "../controllers/publicController";
import { publicSubmissionLimiter } from "../middleware/rateLimit";

const router = Router();

router.get("/services", getPublicServices);
router.get("/estimator", getPublicEstimator);
router.get("/availability", getPublicAvailability);

router.post("/quotes", publicSubmissionLimiter, submitPublicQuote);
router.post("/contact", publicSubmissionLimiter, submitPublicContact);
router.post("/bookings", publicSubmissionLimiter, createPublicBooking);

export default router;
