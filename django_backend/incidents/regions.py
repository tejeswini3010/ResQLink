"""Pan-India region seed configurations for Django SQLite database."""

INDIA_REGIONS = {
    "bengaluru": {
        "id": "bengaluru",
        "label": "Bengaluru (NH-44 / ORR)",
        "state": "Karnataka",
        "center": [12.961, 77.638],
        "cameras": [
            ("CAM-BLR-01", "Hebbal Flyover Merge", "Hebbal Flyover Northbound (NH-44), Bengaluru", 13.0358, 77.5970, "HIGHWAY"),
            ("CAM-BLR-02", "Silk Board Junction", "Silk Board Eastbound Signal (ORR), Bengaluru", 12.9177, 77.6238, "INTERSECTION"),
            ("CAM-BLR-03", "Trinity Circle Crosswalk", "Trinity Circle MG Road, Bengaluru", 12.9729, 77.6194, "URBAN_ROAD"),
            ("CAM-BLR-04", "Marathahalli Bridge Ramp", "Marathahalli Outer Ring Road Ramp, Bengaluru", 12.9569, 77.7011, "HIGHWAY"),
        ],
        "ambulances": [
            ("AMB-DEMO-01", "108 EMRI Demo Unit A", "Indiranagar Staging Bay (Demo)", 12.9784, 77.6408, "Available"),
            ("AMB-DEMO-02", "108 EMRI Demo Unit B", "Koramangala Staging Post (Demo)", 12.9296, 77.6213, "Available"),
            ("AMB-DEMO-03", "NHAI Highway Patrol Demo", "Hebbal Circle Response Post (Demo)", 13.0210, 77.6040, "En route"),
            ("AMB-DEMO-04", "Urban Rapid Rescue Demo", "Halasuru Lake Post (Demo)", 12.9810, 77.6200, "Arrived"),
        ],
        "hospitals": [
            ("HOSP-DEMO-01", "St. John's Medical Center (Sample Directory)", "Koramangala Road, Bengaluru", 12.9292, 77.6203, "+91-80-2206-5000 (ER Desk)", "24x7 Emergency Wing, Trauma Bay, CT / MRI Imaging"),
            ("HOSP-DEMO-02", "Manipal Hospital Old Airport Rd (Sample Directory)", "HAL Old Airport Road, Bengaluru", 12.9589, 77.6489, "+91-80-2502-4444 (Casualty)", "24x7 Emergency Wing, Orthopedic & Neuro Unit, Blood Bank"),
            ("HOSP-DEMO-03", "Aster CMI Hebbal (Sample Directory)", "NH-44 Bellary Road, Hebbal, Bengaluru", 13.0543, 77.5924, "+91-80-4342-0100 (Trauma)", "24x7 Emergency Wing, ICU Stabilization, CT Scan"),
            ("HOSP-DEMO-04", "Sakra World Emergency Pavilion (Sample Directory)", "Outer Ring Road, Bellandur, Bengaluru", 12.9265, 77.6844, "+91-80-4969-4969 (ER)", "24x7 Emergency Wing, Ambulance Bay"),
        ],
        "incidents": [
            ("INC-DEMO-01", "CCTV_ALERT", "Silk Board Eastbound Signal (ORR), Bengaluru", 12.9178, 77.6240, "OpenCV prototype flagged sudden motorcycle stoppage in eastbound lane. Requires coordinator verification; visual data cannot confirm injury.", "CCTV Suspected Collision", "INTERSECTION", 1, "UNKNOWN", "CCTV CAM-BLR-02", "", "CAM-BLR-02", "", "PENDING_VERIFICATION", "ALERT_RECEIVED", None, None, True),
            ("INC-DEMO-02", "VEHICLE_ALERT", "Hebbal Flyover Northbound (NH-44), Bengaluru", 13.0359, 77.5973, "[SIMULATED] Demo connected vehicle reported 7.2G impact and airbag trigger across 2 vehicles.", "Vehicle Crash Telemetry", "HIGHWAY", 2, "HIGH_G_AIRBAG", "Device DEMO-VEH-884", "", None, "DEMO-VEH-884", "VERIFIED", "AMBULANCE_EN_ROUTE", "AMB-DEMO-03", "HOSP-DEMO-03", True),
            ("INC-DEMO-03", "PUBLIC_REPORT", "Marathahalli Outer Ring Road Ramp, Bengaluru", 12.9571, 77.7013, "Bystander reported pedestrian struck near crosswalk; victim conscious with leg injury.", "Pedestrian Impact", "HIGHWAY", 1, "INJURY_REPORTED", "Public Witness (Demo)", "9800000001", None, "", "VERIFIED", "ARRIVAL_RECORDED", "AMB-DEMO-04", "HOSP-DEMO-02", False),
            ("INC-DEMO-04", "PUBLIC_REPORT", "Trinity Circle MG Road, Bengaluru", 12.9729, 77.6194, "Minor bumper contact in slow queue; vehicles pulled aside with no injuries.", "Minor Fender Bender", "URBAN_ROAD", 2, "NO_INJURY", "Commuter (Demo)", "9800000002", None, "", "REJECTED", "INCIDENT_REVIEWED", None, None, False),
        ],
    },
    "delhi": {
        "id": "delhi",
        "label": "Delhi NCR (NH-48 / Ring Rd)",
        "state": "Delhi / NCR",
        "center": [28.6139, 77.209],
        "cameras": [
            ("CAM-DEL-01", "Dhaula Kuan Junction", "Dhaula Kuan Flyover Merge (NH-48), New Delhi", 28.5919, 77.1615, "HIGHWAY"),
            ("CAM-DEL-02", "AIIMS Ring Road Crossing", "AIIMS Flyover Intersection, New Delhi", 28.5672, 77.2100, "INTERSECTION"),
            ("CAM-DEL-03", "ITO Vikas Marg Signal", "ITO Crossing, Central Delhi", 28.6289, 77.2414, "URBAN_ROAD"),
        ],
        "ambulances": [
            ("AMB-DEMO-DL1", "CATS 102/108 Demo Unit A", "Safdarjung Staging Bay (Demo)", 28.5685, 77.2050, "Available"),
            ("AMB-DEMO-DL2", "NHAI Highway Trauma Demo", "Dhaula Kuan Patrol Post (Demo)", 28.5935, 77.1645, "En route"),
        ],
        "hospitals": [
            ("HOSP-DEL-01", "AIIMS Jai Prakash Narayan Apex Trauma Centre (Sample)", "Ring Road, Safdarjung Enclave, New Delhi", 28.5674, 77.2072, "+91-11-2673-1166 (Trauma)", "Level-1 Trauma Centre, 24x7 Emergency, Neuro & Ortho"),
            ("HOSP-DEL-02", "Ram Manohar Lohia Hospital (Sample)", "Baba Kharak Singh Marg, New Delhi", 28.6256, 77.2023, "+91-11-2340-4446 (Casualty)", "24x7 Emergency Wing, ICU Stabilization, Blood Bank"),
            ("HOSP-DEL-03", "Lok Nayak Hospital (Sample)", "Jawaharlal Nehru Marg, New Delhi", 28.6383, 77.2392, "+91-11-2323-2400 (ER)", "24x7 Emergency Wing, CT Scan"),
        ],
        "incidents": [
            ("INC-DEMO-01", "CCTV_ALERT", "AIIMS Flyover Intersection, New Delhi", 28.5672, 77.2100, "OpenCV prototype flagged sudden two-wheeler stoppage near Ring Road exit. Needs human verification.", "CCTV Suspected Collision", "INTERSECTION", 1, "UNKNOWN", "CCTV CAM-DEL-02", "", "CAM-DEL-02", "", "PENDING_VERIFICATION", "ALERT_RECEIVED", None, None, True),
            ("INC-DEMO-02", "VEHICLE_ALERT", "Dhaula Kuan Flyover Merge (NH-48), New Delhi", 28.5919, 77.1615, "[SIMULATED] 6.9G highway collision & airbag trigger across 2 vehicles.", "Vehicle Crash Telemetry", "HIGHWAY", 2, "HIGH_G_AIRBAG", "Device DEMO-DL-401", "", None, "DEMO-DL-401", "VERIFIED", "AMBULANCE_EN_ROUTE", "AMB-DEMO-DL2", "HOSP-DEL-01", True),
        ],
    },
    "mumbai": {
        "id": "mumbai",
        "label": "Mumbai (WEH / Bandra)",
        "state": "Maharashtra",
        "center": [19.076, 72.8777],
        "cameras": [
            ("CAM-MUM-01", "Bandra Reclamation Merge", "Western Express Highway, Bandra, Mumbai", 19.0544, 72.8402, "HIGHWAY"),
            ("CAM-MUM-02", "Sion Hospital Circle", "Sion Circle Eastern Express Hwy, Mumbai", 19.0402, 72.8617, "INTERSECTION"),
        ],
        "ambulances": [
            ("AMB-DEMO-MH1", "MEMS 108 Demo Unit A", "Bandra Kurla Post (Demo)", 19.0653, 72.8681, "Available"),
            ("AMB-DEMO-MH2", "MEMS 108 Demo Unit B", "Dadar TT Circle Post (Demo)", 19.0178, 72.8478, "Available"),
        ],
        "hospitals": [
            ("HOSP-MUM-01", "Lokmanya Tilak Municipal (Sion) Hospital (Sample)", "Sion West, Mumbai", 19.0407, 72.8599, "+91-22-2406-3000 (Trauma)", "24x7 Trauma Care, Emergency Ward, Blood Bank"),
            ("HOSP-MUM-02", "Lilavati Hospital Bandra (Sample)", "Bandra Reclamation, Mumbai", 19.0511, 72.8289, "+91-22-2675-1000 (ER)", "24x7 Emergency Wing, CT / MRI, Cardiac & Neuro"),
        ],
        "incidents": [
            ("INC-DEMO-01", "PUBLIC_REPORT", "Western Express Highway, Bandra, Mumbai", 19.0544, 72.8402, "Bystander reported auto-rickshaw and bike collision near highway merge.", "Road Collision", "HIGHWAY", 2, "INJURY_REPORTED", "Commuter (Demo)", "9800000003", None, "", "PENDING_VERIFICATION", "ALERT_RECEIVED", None, None, False),
        ],
    },
    "chennai": {
        "id": "chennai",
        "label": "Chennai (OMR / Guindy)",
        "state": "Tamil Nadu",
        "center": [13.035, 80.235],
        "cameras": [
            ("CAM-CHN-01", "Kathipara Cloverleaf", "Guindy Kathipara Junction, Chennai", 13.0068, 80.2036, "INTERSECTION"),
            ("CAM-CHN-02", "Tidel Park OMR Signal", "Rajiv Gandhi Salai (OMR), Taramani, Chennai", 12.9896, 80.2485, "HIGHWAY"),
        ],
        "ambulances": [
            ("AMB-DEMO-TN1", "TN 108 GVK EMRI Demo A", "Adyar Staging Bay (Demo)", 13.0012, 80.2565, "Available"),
        ],
        "hospitals": [
            ("HOSP-CHN-01", "Rajiv Gandhi Govt General Hospital (Sample)", "Park Town, Chennai", 13.0815, 80.2758, "+91-44-2530-5000 (Trauma)", "24x7 Trauma Wing, Emergency ICU, CT Scan"),
            ("HOSP-CHN-02", "Apollo Speciality OMR (Sample)", "Old Mahabalipuram Rd, Chennai", 12.9616, 80.2442, "+91-44-2496-1111 (ER)", "24x7 Emergency, Orthopedic Care"),
        ],
        "incidents": [
            ("INC-DEMO-01", "CCTV_ALERT", "Guindy Kathipara Junction, Chennai", 13.0068, 80.2036, "OpenCV prototype flagged stationary two-wheeler cluster near flyover ramp.", "CCTV Suspected Collision", "INTERSECTION", 2, "UNKNOWN", "CCTV CAM-CHN-01", "", "CAM-CHN-01", "", "PENDING_VERIFICATION", "ALERT_RECEIVED", None, None, True),
        ],
    },
    "hyderabad": {
        "id": "hyderabad",
        "label": "Hyderabad (ORR / Hitech)",
        "state": "Telangana",
        "center": [17.425, 78.42],
        "cameras": [
            ("CAM-HYD-01", "Gachibowli ORR Interchange", "Gachibowli Outer Ring Rd, Hyderabad", 17.4401, 78.3489, "HIGHWAY"),
            ("CAM-HYD-02", "Punjagutta Flyover Signal", "Punjagutta Crossroad, Hyderabad", 17.4262, 78.4521, "INTERSECTION"),
        ],
        "ambulances": [
            ("AMB-DEMO-TS1", "TG 108 EMRI Demo Unit", "Jubilee Hills Checkpost (Demo)", 17.4286, 78.4125, "Available"),
        ],
        "hospitals": [
            ("HOSP-HYD-01", "NIMS Trauma & Emergency Block (Sample)", "Punjagutta, Hyderabad", 17.4227, 78.4518, "+91-40-2348-9000 (ER)", "24x7 Trauma Care, Neurosurgery, Blood Bank"),
            ("HOSP-HYD-02", "Continental Hospitals Gachibowli (Sample)", "Nanakramguda Financial Dist, Hyderabad", 17.4177, 78.3396, "+91-40-6700-0000 (ER)", "24x7 Emergency Wing, Trauma Bay"),
        ],
        "incidents": [
            ("INC-DEMO-01", "VEHICLE_ALERT", "Gachibowli Outer Ring Rd, Hyderabad", 17.4401, 78.3489, "[SIMULATED] High-G deceleration detected on ORR approach.", "Vehicle Crash Telemetry", "HIGHWAY", 2, "HIGH_G_AIRBAG", "Device DEMO-HYD-112", "", None, "DEMO-HYD-112", "PENDING_VERIFICATION", "ALERT_RECEIVED", None, None, True),
        ],
    },
    "kolkata": {
        "id": "kolkata",
        "label": "Kolkata (EM Bypass / Maa)",
        "state": "West Bengal",
        "center": [22.55, 88.385],
        "cameras": [
            ("CAM-KOL-01", "Science City EM Bypass", "EM Bypass & Maa Flyover Junction, Kolkata", 22.5396, 88.3956, "HIGHWAY"),
            ("CAM-KOL-02", "Esplanade Crossing", "Esplanade Chowringhee Rd, Kolkata", 22.5650, 88.3520, "INTERSECTION"),
        ],
        "ambulances": [
            ("AMB-DEMO-WB1", "WB 102/108 Demo Unit", "Park Circus Staging Bay (Demo)", 22.5432, 88.3663, "Available"),
        ],
        "hospitals": [
            ("HOSP-KOL-01", "SSKM / IPGMER Trauma Centre (Sample)", "AJC Bose Road, Kolkata", 22.5398, 88.3446, "+91-33-2204-1100 (ER)", "24x7 Trauma Wing, Emergency ICU, Blood Bank"),
            ("HOSP-KOL-02", "Fortis EM Bypass (Sample)", "Anandapur EM Bypass, Kolkata", 22.5194, 88.4018, "+91-33-6628-4444 (Casualty)", "24x7 Emergency Wing, CT Scan"),
        ],
        "incidents": [
            ("INC-DEMO-01", "PUBLIC_REPORT", "EM Bypass & Maa Flyover Junction, Kolkata", 22.5396, 88.3956, "Bystander reported two-wheeler skid near flyover ramp; assistance requested.", "Two-Wheeler Skid", "HIGHWAY", 1, "INJURY_REPORTED", "Bystander (Demo)", "9800000004", None, "", "PENDING_VERIFICATION", "ALERT_RECEIVED", None, None, False),
        ],
    },
}
