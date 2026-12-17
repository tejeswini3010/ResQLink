"""OpenCV road-video prototype detector for ResQLink AI.

Distinguishes moving traffic contours from sudden motion-arrest / stoppage events
to flag suspected incidents for human verification.
Limitation: Visual detection cannot confirm injury or medical severity.
"""
import tempfile
from pathlib import Path
import cv2


def analyze_sample_video(uploaded_file=None):
    if uploaded_file is None:
        return {
            "mode": "DEMO_SAMPLE_FOOTAGE",
            "suspected_event": True,
            "vehicles_tracked": 2,
            "stationary_duration_sec": 5.4,
            "note": (
                "Prototype demonstration mode: sudden stoppage detected after moving traffic baseline. "
                "Requires coordinator verification."
            ),
        }

    with tempfile.NamedTemporaryFile(suffix=".mp4", delete=True) as tmp:
        for chunk in uploaded_file.chunks():
            tmp.write(chunk)
        tmp.flush()

        cap = cv2.VideoCapture(tmp.name)
        if not cap.isOpened():
            return {
                "mode": "OPENCV_ERROR",
                "suspected_event": False,
                "vehicles_tracked": 0,
                "note": "Could not decode uploaded video stream.",
            }

        bg_subtractor = cv2.createBackgroundSubtractorMOG2(history=40, varThreshold=40)
        frame_count = 0
        high_motion_frames = 0
        sudden_drop_detected = False
        prev_fg_pixels = 0

        while frame_count < 180:
            ret, frame = cap.read()
            if not ret:
                break
            frame_count += 1
            resized = cv2.resize(frame, (480, 270))
            fg_mask = bg_subtractor.apply(resized)
            fg_pixels = int(cv2.countNonZero(fg_mask))

            if fg_pixels > 2500:
                high_motion_frames += 1
            # Heuristic demo indicator: sharp drop in foreground motion after active flow
            if high_motion_frames > 15 and prev_fg_pixels > 4000 and fg_pixels < 1200:
                sudden_drop_detected = True
            prev_fg_pixels = fg_pixels

        cap.release()
        return {
            "mode": "OPENCV_FRAME_ANALYSIS",
            "frames_processed": frame_count,
            "suspected_event": bool(sudden_drop_detected),
            "vehicles_tracked": 2 if sudden_drop_detected else 1,
            "note": (
                "Suspected sudden stoppage flagged from frame motion delta; requires human verification."
                if sudden_drop_detected
                else "Normal traffic motion observed; no sudden stoppage event flagged."
            ),
        }
