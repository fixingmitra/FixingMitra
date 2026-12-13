const express = require('express');
const controller = require('../controllers/vendorController');
const jobController = require('../controllers/jobController');
const { requireAuth, allowRoles } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const router = express.Router();

router.post('/register', requireAuth, allowRoles('serviceProvider','shopOwner'), upload.fields([
  { name: 'profilePhoto', maxCount: 1 }, { name: 'businessLogo', maxCount: 1 }, { name: 'businessCoverImage', maxCount: 1 },
  { name: 'aadhaarFrontImage', maxCount: 1 }, { name: 'aadhaarBackImage', maxCount: 1 }
]), controller.register);

router.use(requireAuth, allowRoles('serviceProvider','shopOwner'));
router.get('/profile', controller.getProfile);
router.put('/profile', upload.fields([{ name: 'profilePhoto', maxCount: 1 }, { name: 'businessLogo', maxCount: 1 }, { name: 'businessCoverImage', maxCount: 1 }]), controller.updateProfile);
router.patch('/profile/availability', controller.updateAvailability);
router.get('/statistics', controller.statistics);
router.get('/job-post-types', jobController.listPostTypes);
router.get('/jobs', jobController.listJobs);
router.post('/jobs', upload.single('image'), jobController.createJob);
router.put('/jobs/:jobId', upload.single('image'), jobController.updateJob);
router.delete('/jobs/:jobId', jobController.deleteJob);
router.get('/listings', controller.listListings);
router.post('/listings', upload.array('images', 10), controller.createListing);
router.put('/listings/:listingId', upload.array('images', 10), controller.updateListing);
router.patch('/listings/:listingId/status', controller.updateListingStatus);
router.delete('/listings/:listingId', controller.deleteListing);
router.get('/leads', controller.getLeads);
router.get('/leads/:leadId', controller.getLead);
router.patch('/leads/:leadId/status', controller.updateLeadStatus);

module.exports = router;
