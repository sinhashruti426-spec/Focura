import { useEffect, useRef, useState } from "react";
import { FaceDetector, FilesetResolver } from "@mediapipe/tasks-vision";

const TEN_MINUTES_MS = 10 * 60 * 1000;

export function useCameraPresence({ enabled, onAutoPause, onAutoResume, onAutoEnd }) {
  const videoRef = useRef(null);
  const detectorRef = useRef(null);
  const absenceStartRef = useRef(null);
  const callbacksRef = useRef({ onAutoPause, onAutoResume, onAutoEnd });

  useEffect(() => {
    callbacksRef.current = { onAutoPause, onAutoResume, onAutoEnd };
  }, [onAutoPause, onAutoResume, onAutoEnd]);

  const [isPresent, setIsPresent] = useState(true);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [absenceSeconds, setAbsenceSeconds] = useState(0);

  useEffect(() => {
    if (!enabled) {
      absenceStartRef.current = null;
      setAbsenceSeconds(0);
      setCameraReady(false);
      setCameraError("");
      setIsPresent(true);
      return;
    }

    let stream = null;
    let intervalId = null;
    let cancelled = false;

    async function initCamera() {
      try {
        setCameraError("");
        setCameraReady(false);

        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Webcam API is not supported in this browser.");
        }

        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
        );
        if (cancelled) return;

        detectorRef.current = await FaceDetector.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
            delegate: "GPU",
          },
          runningMode: "VIDEO",
        });

        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 320, height: 240, facingMode: "user" },
          audio: false,
        });

        if (cancelled || !videoRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setCameraReady(true);

        intervalId = setInterval(() => {
          const video = videoRef.current;
          const detector = detectorRef.current;
          if (!video || !detector || video.readyState < 2) return;

          const result = detector.detectForVideo(video, performance.now());
          const faceFound = result.detections.length > 0;
          setIsPresent(faceFound);

          if (faceFound) {
            if (absenceStartRef.current !== null) {
              absenceStartRef.current = null;
              setAbsenceSeconds(0);
              callbacksRef.current.onAutoResume?.();
            }
          } else {
            if (absenceStartRef.current === null) {
              absenceStartRef.current = Date.now();
              callbacksRef.current.onAutoPause?.();
            } else {
              const elapsedMs = Date.now() - absenceStartRef.current;
              setAbsenceSeconds(Math.floor(elapsedMs / 1000));
              if (elapsedMs >= TEN_MINUTES_MS) {
                clearInterval(intervalId);
                absenceStartRef.current = null;
                setAbsenceSeconds(0);
                callbacksRef.current.onAutoEnd?.();
              }
            }
          }
        }, 1000);
      } catch (err) {
        if (cancelled) return;
        const denied = err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError";
        setCameraError(
          denied
            ? "Webcam permission denied. Presence cannot be verified."
            : err?.message || "Could not access webcam."
        );
        setCameraReady(false);
        setIsPresent(false);
      }
    }

    initCamera();

    return () => {
      cancelled = true;
      if (intervalId) clearInterval(intervalId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
      detectorRef.current?.close?.();
      detectorRef.current = null;
    };
  }, [enabled]);

  return { videoRef, isPresent, cameraReady, cameraError, absenceSeconds };
}