import { sensorCaps } from './sensorTypes.js'

/**
 * Hardware dictionary — aircraft and payloads, decoupled (T1.1).
 *
 * AIRCRAFT holds what belongs to the airframe: mission speed limits, default
 * battery duration, the WPML drone enums and the list of mountable payloads.
 * PAYLOADS holds what belongs to the sensor: optics (camera) or beam geometry
 * (lidar), trigger limits and the WPML payload enums. Integrated drones list
 * exactly one payload (the UI only shows the payload dropdown when there is a
 * choice); modular aircraft (M300) list several, including CUSTOM.
 *
 * Aircraft fields:
 *  - label:      name shown in the dropdown (CUSTOM's is translated on
 *                screen by aircraftLabel)
 *  - speedRange: mission speed limits (m/s), clamped in the UI
 *  - batteryMin: nominal battery duration (min, DJI spec max). Missions no
 *                longer use it directly: they fly the USEFUL time per set
 *                from the equipment settings (src/mission/equipment.js).
 *                It converts legacy projects (batteryMinFor +
 *                legacyUsefulMin) and seeds estimates for aircraft
 *                without a preset.
 *  - wpml:       { droneEnumValue, droneSubEnumValue } for template/waylines
 *  - payloadPositions: the payload mounts (`wpml:payloadPositionIndex`) the
 *                airframe has, first entry is the default; the UI only
 *                shows the choice when there is more than one
 *  - payloads:   ids into PAYLOADS, first entry is the default
 *
 * Payload fields:
 *  - label:        short name (payload dropdown / composed hardware label);
 *                  CUSTOM's is translated by payloadLabel
 *  - desc:         descriptive text for the specs line (payloadDesc)
 *  - payloadLabel: short code for the specs line
 *  - type:         'camera' | 'lidar' | 'magnetometer' | 'custom' (manual
 *                  camera or LiDAR). A magnetometer has no optics, no gimbal
 *                  and no trigger: the lines are spaced by hand and the KMZ
 *                  carries no camera action at all
 *  - byAircraft:   optional per-aircraft facts of the pair, keyed by aircraft
 *                  id: `wpml` (the enums the KMZ declares with this payload on
 *                  that aircraft; null = not known yet), `standIn` (name of
 *                  the DJI camera declared in place of a payload DJI does not
 *                  list), `flown` (a KMZ with these values was flown) and
 *                  `blocked` (reason key: the pair cannot be exported until
 *                  reference files from Pilot 2 settle it). See payloadPair
 *  - acquisition:  optional LiDAR acquisition modes (pulse rates with their
 *                  returns and altitude ceilings, scan modes, photo sizes);
 *                  the choice lives in the project (payloadTuning) and
 *                  lidarAcquisition / withAcquisition resolve it
 *  - camera optics: sensorWidth/sensorHeight (mm), focalLength (mm, real),
 *                   imageWidth/imageHeight (px)
 *  - lidar geometry: fov (deg, nominal), effectiveFov (deg, working cut),
 *                    maxPrr (pts/s) — used from T1.2 on
 *  - minTriggerS:  minimum interval between camera triggers (s)
 *  - gimbalPitch:  { min, max } pitch the gimbal can reach (deg); the export
 *                  clamps to it and the preflight warns (WPML common-element
 *                  table for the M3E class; spec sheets for the others)
 *  - imageFormat:  optional WPML `imageFormat` (visable | ir | ...) written in
 *                  the template's payloadParam, for multi-lens payloads
 *  - imageSource:  optional DJI XMP `ImageSource` value written in the EXIF of
 *                  this camera's photos (WideCamera, InfraredCamera, ...); the
 *                  planned-vs-measured tool uses it to keep only this camera's
 *                  files when the aircraft writes one file per lens
 *  - smartOblique: optional { views }: Pilot 2 swings the camera between photos of a
 *                  single grid (src/mission/smartOblique.js)
 *  - maxAglM:      optional operational AGL ceiling (warning, T1.3)
 *  - wpml:         { payloadEnumValue, payloadSubEnumValue } (confirm
 *                    against DJI WPML docs if Pilot 2 rejects the import).
 *                  The mount (`payloadPositionIndex`) is not the payload's:
 *                  the aircraft lists its mounts and the project keeps the
 *                  one chosen (drone.payloadPositionIndex).
 *  - wpmlEnumsObserved: true when the payload enums are not in the product
 *                  support page of the DJI Cloud API and come only from KMZ
 *                  written by Pilot 2; the preflight says so until a KMZ of
 *                  ours is imported (docs/VALIDACAO.md, section 5.4)
 */
export const AIRCRAFT = {
  M3E: {
    id: 'M3E',
    label: 'DJI Mavic 3 Enterprise (M3E)',
    speedRange: { min: 1, max: 15 },
    batteryMin: 45,
    // Hovering accuracy from the DJI spec sheet (dji.com/mavic-3-enterprise/specs,
    // checked 2026-09-02): vertical +-0.1 m (vision) / +-0.5 m (GNSS),
    // horizontal +-0.3 m (vision) / +-0.5 m (high-precision positioning);
    // with the RTK module 1 cm + 1 ppm (H) and 1.5 cm + 1 ppm (V). The GNSS
    // figures used here are the conservative ones (route-following error
    // is larger than hovering error; to be calibrated with flight logs).
    positioning: {
      gnss: { verticalM: 0.5, horizontalM: 1.5 },
      rtk: { verticalM: 0.03, horizontalM: 0.02 },
    },
    maxClimbMS: 6, // max ascent speed, normal mode (spec sheet)
    maxDescentMS: 6, // max descent speed (spec sheet)
    wpml: { droneEnumValue: 77, droneSubEnumValue: 0 },
    // integrated camera: the main mount only (gimbalindex 0, DJI product
    // support page, type-subtype-gimbalindex)
    payloadPositions: [0],
    payloads: ['M3E_WIDE'],
  },

  M4T: {
    id: 'M4T',
    label: 'DJI Matrice 4T (M4T)',
    speedRange: { min: 1, max: 15 },
    batteryMin: 49,
    // Same positioning class as the M3E (DJI Matrice 4 series spec sheet,
    // checked 2026-09-02); RTK module optional.
    positioning: {
      gnss: { verticalM: 0.5, horizontalM: 1.5 },
      rtk: { verticalM: 0.03, horizontalM: 0.02 },
    },
    maxClimbMS: 6,
    maxDescentMS: 6, // max descent speed (spec sheet)
    wpml: { droneEnumValue: 99, droneSubEnumValue: 1 },
    // Wide RGB and the thermal camera share the same gimbal (payload enum 89);
    // the medium tele and tele cameras are not modelled (not used for mapping).
    payloadPositions: [0], // integrated gimbal, main mount
    payloads: ['M4T_WIDE', 'M4T_THERMAL'],
  },

  M300RTK: {
    id: 'M300RTK',
    label: 'DJI Matrice 300 RTK',
    // 15, not 17: the 81 KMZ written by Pilot 2 on an M300 RTK never exceed
    // 15 m/s, and the WPML transitional speed is bounded to 15 by the spec.
    speedRange: { min: 1, max: 15 },
    batteryMin: 55,
    // M300 RTK spec sheet: hovering accuracy vertical +-0.1 m (vision) /
    // +-0.5 m (GNSS), horizontal +-0.3 m (vision) / +-1.5 m (GNSS); RTK
    // 1 cm + 1 ppm (H), 1.5 cm + 1 ppm (V). Max ascent 5 m/s (P mode).
    positioning: {
      gnss: { verticalM: 0.5, horizontalM: 1.5 },
      rtk: { verticalM: 0.03, horizontalM: 0.02 },
    },
    maxClimbMS: 5,
    maxDescentMS: 4, // max descent speed, P mode (spec sheet; S mode 5)
    wpml: { droneEnumValue: 60, droneSubEnumValue: 0 },
    // Three gimbal ports (DJI product support page, type-subtype-gimbalindex):
    // 0 = under the aircraft, left (looking towards the nose), 1 = under,
    // right, 2 = on top. 7 is the FPV camera, never a mission payload. The
    // KMZ must name the port the payload is really fitted to: every gimbal
    // and camera action is addressed to it.
    payloadPositions: [0, 1, 2],
    payloads: ['P1', 'MAPPER_PLUS', 'R3', 'CUSTOM'],
  },

  M400: {
    // DJI Matrice 400 spec sheet (enterprise.dji.com/matrice-400/specs,
    // checked 2026-12-19): max ascent 10 m/s, max descent 8 m/s, max
    // horizontal speed 25 m/s, max flight time 59 min (53 min hovering),
    // hovering accuracy +-0.1 m with RTK, +-0.5 m with satellite positioning;
    // RTK 1 cm + 1 ppm (H), 1.5 cm + 1 ppm (V).
    id: 'M400',
    label: 'DJI Matrice 400',
    // the airframe's 25 m/s, not the 15 of the WPML tables: DJI plans its own L3
    // coverage figure at 17 m/s (enterprise.dji.com/zenmuse-l3/faq). Above 15 the
    // preflight warns (speed-above-documented); no route above 15 has been seen here.
    speedRange: { min: 1, max: 25 },
    batteryMin: 59,
    // same conservative GNSS figures as the M300 (route following, not hover)
    positioning: {
      gnss: { verticalM: 0.5, horizontalM: 1.5 },
      rtk: { verticalM: 0.03, horizontalM: 0.02 },
    },
    maxClimbMS: 10,
    maxDescentMS: 8,
    // type 103, sub-type 0: "Enumeration Values of Aircraft, RC and Dock" of
    // the Cloud API product support page (read 2026-12-18). That page lists
    // only the H30 (82) and the H30T (83) as M400 payloads and names the M400
    // in no WPML element table: the payload enums of the P1 and of the L3 on
    // this airframe are not published and come from routes exported by
    // Pilot 2 (payloadPair, byAircraft; #74, #77, #150).
    wpml: { droneEnumValue: 103, droneSubEnumValue: 0 },
    // the WPML version Pilot 2 writes on this airframe, in the 24 routes seen
    wpmlReference: '1.0.6',
    // the 0/1/2 numbering is defined for the M300 only; the single downward
    // connector is taken as 0 until a Pilot 2 file says otherwise
    payloadPositions: [0],
    payloads: ['P1', 'L3', 'R3', 'CUSTOM'],
  },

  CUSTOM: {
    id: 'CUSTOM',
    label: 'Custom',
    speedRange: { min: 1, max: 20 },
    batteryMin: 25,
    positioning: {
      gnss: { verticalM: 1, horizontalM: 2 },
      rtk: { verticalM: 0.05, horizontalM: 0.03 },
    },
    maxClimbMS: 4,
    maxDescentMS: 4, // max descent speed (spec sheet)
    // Default enums, editable in the custom editor of the UI:
    wpml: { droneEnumValue: 60, droneSubEnumValue: 0 },
    // The M300's three ports: the custom aircraft defaults to the M300 enums
    // and is the way to plan a modular airframe the catalogue lacks; the
    // 0/1/2 numbering is the only one the DJI documentation defines.
    payloadPositions: [0, 1, 2],
    payloads: ['CUSTOM'],
  },
}

export const PAYLOADS = {
  M3E_WIDE: {
    id: 'M3E_WIDE',
    label: 'Wide RGB',
    desc: 'Wide RGB — CMOS 4/3"',
    payloadLabel: 'XT24',
    type: 'camera',
    sensorWidth: 17.3,
    sensorHeight: 13.0,
    focalLength: 12.2,
    imageWidth: 5280,
    imageHeight: 3956,
    minTriggerS: 0.7,
    // WPML common-element, gimbalPitchRotateAngle: M3E/M3T [-90, 35]
    gimbalPitch: { min: -90, max: 35 },
    wpml: { payloadEnumValue: 66, payloadSubEnumValue: 0 },
  },

  M4T_WIDE: {
    // Confirmed against the EXIF of an original photo from the aircraft
    // (DJI_20260729123329_0001_V.JPG, firmware 10.00.21.17, 2026-07-29):
    // FocalLength 6.72 mm, FocalLengthIn35mmFormat 24, f/1.7, image
    // 4032x3024, XMP ImageSource "WideCamera". Spec sheet (dji.com/
    // matrice-4-series/specs): 1/1.3" CMOS, 48 MP effective, FOV 82 deg,
    // photo 8064x6048 (48 MP) or 4032x3024 (12 MP). Sensor size from the
    // pixel pitch: 4032 x 2.4 um = 9.7 mm by 3024 x 2.4 um = 7.3 mm
    // (diagonal 12.1 mm, crop factor 3.57); the 6.72 mm focal gives a
    // diagonal FOV of 84 deg, the published 82 deg being the dewarped image.
    // Image size is the 12 MP mode the aircraft actually wrote — the mode
    // Pilot 2 uses unless 48 MP is selected; GSD at 100 m: 3.6 cm/px
    // (1.8 cm/px in 48 MP mode, set the custom sensor to 8064 px for that).
    id: 'M4T_WIDE',
    label: 'Wide RGB',
    desc: 'Wide RGB — CMOS 1/1.3" (12 MP)',
    payloadLabel: 'W24',
    type: 'camera',
    imageSource: 'WideCamera',
    // Matrice 4 series spec sheet: gimbal tilt -90 to +35 deg (confirm in flight)
    gimbalPitch: { min: -90, max: 35 },
    // Multi-lens payload: the template's payloadParam names the lens and every
    // camera action carries it as payloadLensIndex. `visable`, with that
    // spelling, not `wide`: every real Matrice 4 file written by Pilot 2 uses
    // it for visible light in both fields (an M4E waypoint mission, an M4T
    // patrol with payload 89, an M4T DEM template with "visable,ir"), and the
    // live common-element page (2026-11) lists `visable` in payloadLensIndex
    // with "M4D/M4TD only supports visable and ir". Known limit: `visable`
    // does not choose between the wide and the tele cameras of the M4T; the
    // photo comes from the zoom set on the camera at that moment. Still to
    // confirm in flight (docs/VALIDACAO.md, section 5).
    imageFormat: 'visable',
    sensorWidth: 9.7,
    sensorHeight: 7.3,
    focalLength: 6.72,
    imageWidth: 4032,
    imageHeight: 3024,
    minTriggerS: 0.7,
    // cinco direcções numa só rota (perguntas frequentes do Matrice 4)
    smartOblique: { views: 5 },
    wpml: { payloadEnumValue: 89, payloadSubEnumValue: 0 },
  },

  M4T_THERMAL: {
    // Confirmed against the EXIF of the paired R-JPEG
    // (DJI_20260729123329_0001_T.JPG, same flight): FocalLength 12 mm,
    // FocalLengthIn35mmFormat 52, f/1.0, image 1280x1024, XPKeywords
    // "irsr;rjpeg" (infrared super-resolution), XMP ImageSource
    // "InfraredCamera". Spec sheet: uncooled VOx microbolometer, 640x512,
    // pixel pitch 12 um, DFOV 45 deg. Sensor size from the pitch: 640 x
    // 12 um = 7.68 mm by 512 x 12 um = 6.14 mm (diagonal 9.83 mm; with the
    // 12 mm focal the DFOV is 44.5 deg). The image size here is the
    // physical detector, so the GSD (10 cm/px at 100 m) is the one the
    // microbolometer actually resolves, not the upscaled 1280x1024 file.
    // Same gimbal and WPML payload enum as the wide camera; the lens is
    // named by imageFormat / payloadLensIndex `ir`, as in the real M4T files.
    id: 'M4T_THERMAL',
    label: 'Thermal IR',
    desc: 'Thermal — VOx 640×512, 12 µm, DFOV 45°',
    payloadLabel: 'IR',
    type: 'camera',
    imageSource: 'InfraredCamera',
    gimbalPitch: { min: -90, max: 35 },
    // without this the thermal mission would shoot the wide lens (Pilot 2 default)
    imageFormat: 'ir',
    sensorWidth: 7.68,
    sensorHeight: 6.14,
    focalLength: 12,
    imageWidth: 640,
    imageHeight: 512,
    // Interval shooting on the thermal camera is slower than on the RGB
    // ones; 2 s is a conservative figure until measured in the field.
    minTriggerS: 2,
    wpml: { payloadEnumValue: 89, payloadSubEnumValue: 0 },
  },

  P1: {
    // payloadSubEnumValue 1: 15 real KMZ exported by Pilot 2 with the P1 on
    // an M300 all write 50/1, not the 50/0 shipped before. The P1 is not in
    // the camera table of the live product support page (2026-11), which
    // lists only the H20/H30 series for the M300; 50/0 is the fallback
    // (docs/VALIDACAO.md, section 5.4).
    id: 'P1',
    label: 'Zenmuse P1',
    desc: 'Zenmuse P1 — Full Frame',
    payloadLabel: 'P1',
    type: 'camera',
    sensorWidth: 35.9,
    sensorHeight: 24.0,
    // DL mount: the 24, 35 and 50 mm lenses of the P1 spec sheet (FOV 84, 63.5 and
    // 46.8 deg). The one mounted lives in the project (payloadTuning.P1.lensMm);
    // without it, the 35 mm of every project saved so far. Nothing in the KMZ
    // names the lens: the routes exported by Pilot 2 that we have carry none.
    lenses: [24, 35, 50],
    // oblíqua inteligente (src/mission/smartOblique.js): M300 RTK e M350 RTK na tabela do
    // WPML; no M400, as rotas do Pilot 2 com a P1 trazem o mesmo campo, desligado
    smartOblique: { views: 5 },
    focalLength: 35.0,
    imageWidth: 8192,
    imageHeight: 5460,
    minTriggerS: 0.7,
    // Zenmuse P1 spec sheet: pitch -120 to +30 deg
    gimbalPitch: { min: -120, max: 30 },
    wpml: { payloadEnumValue: 50, payloadSubEnumValue: 1 },
    wpmlEnumsObserved: true,
    // On the M400 three area routes exported by Pilot 2 (2026-12-22, WPML
    // 1.0.6, #74) write the same 50/1 at position 0 and dewarping off: the
    // distortion is left for the photogrammetry software to model. One of
    // them autofocuses at the first point and locks ("firstPoint"), which is
    // what the export writes; the other two ("custom") carry no focus action
    // at all and leave the focus as the camera had it.
    byAircraft: {
      M400: {
        wpml: { payloadEnumValue: 50, payloadSubEnumValue: 1 },
        payloadParam: { focusMode: 'firstPoint', dewarpingEnable: 0 },
      },
    },
  },

  MAPPER_PLUS: {
    // YellowScan Mapper+ (Livox AVIA) on the M300 Skyport mount.
    // Source: yellowscan.com/products/mapper-plus (checked 2026-08-18):
    // FOV 70.4 deg nominal, 240 kHz PRR (single return), 100 m max AGL.
    // payloadEnumValue 65535: the 2024 common-element table listed 65534 as
    // "PSDK Payload Device" (dji-sdk/cloud-api-doc, frozen in 2024-11; the
    // dictionary in tests/spec/ now comes from the live pages), but 66 real KMZ
    // exported by Pilot 2 on this very aircraft (M300 RTK, 2023-2026,
    // third-party payloads on the Skyport mount) all write 65535/0. The live
    // product support page (2026-11) lists neither and says the M300 "can't
    // support third-party payload now". Observed device behaviour wins over
    // the table; still to be confirmed by importing one of our KMZ, with
    // 65534/0 as the fallback (docs/VALIDACAO.md, section 5.4).
    id: 'MAPPER_PLUS',
    label: 'YellowScan Mapper+',
    desc: 'YellowScan Mapper+ — LiDAR Livox AVIA',
    payloadLabel: 'Mapper+',
    type: 'lidar',
    fov: 70.4, // nominal full beam aperture (deg)
    effectiveFov: null, // working cut set in the UI; null = fly the nominal
    maxPrr: 240000, // pts/s, single-return figure (T2.1 density estimator)
    maxAglM: 100, // operational ceiling (T1.3 warning)
    // The pilot flies the IMU initialisation pattern by hand (YellowScan's U); the
    // KMZ does not carry it, the field checklist describes it (ChecklistPage)
    manualImu: true,
    wpml: { payloadEnumValue: 65535, payloadSubEnumValue: 0 },
    wpmlEnumsObserved: true,
  },

  L3: {
    // Zenmuse L3 spec sheet (enterprise.dji.com/zenmuse-l3/specs, checked
    // 2026-12-19). LiDAR FOV 80 deg horizontal (3 deg vertical in linear
    // scanning, 80 deg in star-shaped and non-repetitive); pulse rates 100,
    // 350, 1000 and 2000 kHz with 4/8/16, 4/8/16, 4/8 and 4 returns;
    // recommended flight altitude below 500, 300, 100 and 50 m; minimum
    // effective detection distance 10 m. Two 100 MP RGB cameras (photo
    // 12288x8192 or 6144x4096). Matrice 400 only, on the L3 single gimbal
    // connector. The WPML side is not published; what the export writes
    // comes from an area route created and exported by DJI Pilot 2 on an
    // M400 with the L3 (2026-12-21, #77): payload 117/1 at position 0,
    // WPML 1.0.6, and the acquisition values in acquisition.wpml.
    id: 'L3',
    label: 'Zenmuse L3',
    desc: 'Zenmuse L3 — LiDAR 1535 nm + 2 × RGB 100 MP',
    payloadLabel: 'L3',
    type: 'lidar',
    fov: 80,
    effectiveFov: null,
    maxPrr: 350000, // the default pulse rate; withAcquisition sets the chosen one
    maxAglM: 300, // ceiling of the default pulse rate; idem
    minRangeM: 10,
    // records a point cloud: the export writes the recordPointCloud,
    // aircraftCalibration and time-lapse photo actions of the reference
    // route (src/utils/exporters.js, pointCloudGroups)
    pointCloud: true,
    acquisition: {
      rates: [
        // single return seen in the files at 100 and 1000 kHz only (#150)
        { khz: 100, returns: [1, 4, 8, 16], maxAglM: 500 },
        { khz: 350, returns: [4, 8, 16], maxAglM: 300 },
        { khz: 1000, returns: [1, 4, 8], maxAglM: 100 },
        { khz: 2000, returns: [4], maxAglM: 50 },
      ],
      scanModes: ['linear', 'star', 'nonRepetitive'],
      photoSizes: ['25mp', '100mp'],
      // the values of the Pilot 2 reference route (#77); whether they are
      // Pilot 2's own defaults or what was left from a previous mission is
      // not known
      defaults: {
        rateKhz: 350,
        returns: 16,
        scanMode: 'nonRepetitive',
        photoSize: '100mp',
        imuCalibration: true,
      },
      // The WPML value of each setting, as Pilot 2 writes it in 21 routes
      // exported on an M400 with the L3 (2026-12-21 and 22, #77, #150). The
      // names cannot be deduced; a setting without a value here blocks the
      // export (pointCloudWpml, preflight).
      wpml: {
        rates: { 100: 100000, 350: 350000, 1000: 1000000, 2000: 2000000 },
        returns: {
          1: 'singleReturnStrongest',
          4: 'quadrupleReturn',
          8: 'octupleReturn',
          16: 'sedecupleReturn',
        },
        scanModes: {
          linear: 'repetitive',
          star: 'repetitivePro',
          nonRepetitive: 'nonRepetitive',
        },
        photoSizes: { '25mp': 'default_l', '100mp': 'large' },
        // the shortest time-lapse interval of the RGB photos in those routes,
        // the same with 25 and with 100 MP; the camera itself needs less (0.5
        // and 1 s in JPEG, spec sheet checked 2026-12-29) (pointCloudPhotos computes the one in use)
        shootIntervalS: 2.00099945068359,
        // aircraftCalibration: three passes of 30 m, at the start of the
        // first line and at the end of the last
        calibration: { times: 3, distanceM: 30 },
        // straight run past each end of a line (Pilot 2 writes 30 m)
        lineExtensionM: 30,
        // the WPML version Pilot 2 wrote the reference route with
        wpmlVersion: '1.0.6',
      },
      // Minimum over single-pass mean density, by scan mode and pulse rate
      // (kHz): the lowest value along each curve of the L3 user manual (page 7,
      // 20 % overlap, 15 m/s), rounded down. docs/METODOS.md, section 2.
      minimumShare: {
        linear: { 100: 0.73, 350: 0.8, 1000: 0.82, 2000: 0.82 },
        star: { 100: 0.57, 350: 0.64, 1000: 0.66, 2000: 0.7 },
        nonRepetitive: { 100: 0.41, 350: 0.41, 1000: 0.42, 2000: 0.43 },
      },
    },
    byAircraft: { M400: { wpml: { payloadEnumValue: 117, payloadSubEnumValue: 1 } } },
  },

  R3: {
    // SENSYS MagDrone R3: two triaxial fluxgates on a bar and a 200 Hz data
    // logger, fitted to the landing gear by two brackets. It is not a DJI
    // payload and the gimbal port stays empty, so the KMZ has to name a DJI
    // camera in its place. On the M300 RTK that is the Zenmuse H20 (42): the
    // value of the UgCS mission flown in December 2026 (WPML 1.0.0, no
    // action, payloadPositionIndex 0). On the M400 nothing flew yet; the H20
    // series does not fit that airframe, so the stand-in is the H30 (82),
    // the first camera the product support page lists for the M400.
    id: 'R3',
    label: 'SENSYS MagDrone R3',
    desc: 'SENSYS MagDrone R3 — 2 × fluxgate, 200 Hz',
    payloadLabel: 'R3',
    type: 'magnetometer',
    sampleHz: 200,
    byAircraft: {
      M300RTK: {
        wpml: { payloadEnumValue: 42, payloadSubEnumValue: 0 },
        standIn: 'Zenmuse H20',
        flown: true,
      },
      M400: {
        wpml: { payloadEnumValue: 82, payloadSubEnumValue: 0 },
        standIn: 'Zenmuse H30',
        flown: false,
      },
    },
  },

  CUSTOM: {
    id: 'CUSTOM',
    label: 'Custom',
    desc: 'Definido manualmente',
    payloadLabel: '—',
    type: 'custom',
    // sem minTriggerS: o intervalo da câmara não se sabe. Avisa-se com o de omissão, e a
    // velocidade não baixa sozinha (cameraSpeed)
    // conservative envelope for an unknown gimbal
    gimbalPitch: { min: -90, max: 30 },
    // Default enums, editable in the custom editor of the UI:
    wpml: { payloadEnumValue: 50, payloadSubEnumValue: 0 },
  },
}

/**
 * The facts of an aircraft + payload pair: the enums the KMZ declares with
 * this payload on this aircraft, and what is known about them.
 *  - `wpml`: { payloadEnumValue, payloadSubEnumValue }, or null when nobody
 *    knows them yet (the export refuses, missionWpml);
 *  - `blocked`: reason key when the pair cannot be exported (the preflight
 *    says what is missing), else null;
 *  - `standIn`: the DJI camera declared in place of a payload DJI does not
 *    list, else null; `flown`: a KMZ with these values was flown.
 * A payload without `byAircraft` for this aircraft uses its own `wpml`.
 * @param {{id?: string}|null|undefined} aircraft
 * @param {{wpml?: any, byAircraft?: Record<string, any>}|null|undefined} payload
 * @returns {{wpml: {payloadEnumValue: number, payloadSubEnumValue: number}|null,
 *   blocked: string|null, standIn: string|null, flown: boolean|null}}
 */
export function payloadPair(aircraft, payload) {
  const own = payload?.byAircraft?.[aircraft?.id ?? '']
  if (!own) return { wpml: payload?.wpml ?? null, blocked: null, standIn: null, flown: null }
  return {
    wpml: own.wpml ?? null,
    blocked: own.blocked ?? null,
    standIn: own.standIn ?? null,
    flown: typeof own.flown === 'boolean' ? own.flown : null,
  }
}

/**
 * The acquisition settings of a LiDAR with modes (the L3), from what the
 * project keeps for it (payloadTuning[payloadId]): pulse rate, number of
 * returns, scan mode, photo size and IMU calibration, each snapped to what
 * the payload offers (a rate the sensor lacks falls back to the default, a
 * number of returns the rate does not allow to the highest it does). null
 * for payloads without modes.
 * @param {{acquisition?: any}|null|undefined} payload
 * @param {Record<string, any>|null|undefined} tuning
 * @returns {{rateKhz: number, returns: number, scanMode: string, photoSize: string,
 *   imuCalibration: boolean, maxAglM: number, returnsAllowed: number[]}|null}
 */
export function lidarAcquisition(payload, tuning) {
  const a = payload?.acquisition
  if (!a) return null
  const t = tuning ?? {}
  const rate =
    a.rates.find((r) => r.khz === t.rateKhz) ?? a.rates.find((r) => r.khz === a.defaults.rateKhz)
  const wanted = Number.isInteger(t.returns) ? t.returns : a.defaults.returns
  const returns = rate.returns.includes(wanted)
    ? wanted
    : Math.max(...rate.returns.filter((n) => n <= wanted), rate.returns[0])
  return {
    rateKhz: rate.khz,
    returns,
    scanMode: a.scanModes.includes(t.scanMode) ? t.scanMode : a.defaults.scanMode,
    photoSize: a.photoSizes.includes(t.photoSize) ? t.photoSize : a.defaults.photoSize,
    imuCalibration:
      typeof t.imuCalibration === 'boolean' ? t.imuCalibration : a.defaults.imuCalibration,
    maxAglM: rate.maxAglM,
    returnsAllowed: rate.returns,
  }
}

/**
 * What the project keeps of those settings: the values in use, except that the
 * number of returns stays the one asked for. A rate that does not allow it
 * lowers what is flown (lidarAcquisition), and it comes back with the rate.
 * null for payloads without modes.
 * @param {{acquisition?: any}|null|undefined} payload
 * @param {Record<string, any>|null|undefined} tuning
 * @returns {{rateKhz: number, returns: number, scanMode: string, photoSize: string,
 *   imuCalibration: boolean}|null}
 */
export function keptAcquisition(payload, tuning) {
  const acq = lidarAcquisition(payload, tuning)
  if (!acq) return null
  const { maxAglM: _cap, returnsAllowed: _allowed, ...kept } = acq
  const asked = tuning?.returns ?? payload?.acquisition.defaults.returns
  const offered = payload?.acquisition.rates.some((r) => r.returns.includes(asked))
  return offered ? { ...kept, returns: asked } : kept
}

/**
 * The WPML side of a LiDAR that records a point cloud (the L3): the
 * acquisition settings translated into the values of the template's
 * payloadParam, the calibration and the photo interval, and `missing`,
 * the settings with no value confirmed by a Pilot 2 file ('rate',
 * 'returns', 'scan', 'photo'). null for other payloads.
 * @param {any} payload
 * @param {ReturnType<typeof lidarAcquisition>} acq
 * @returns {{samplingRate: number|null, returnMode: string|null,
 *   scanningMode: string|null, photoSize: string|null, modelColoringEnable: number,
 *   imuCalibration: boolean, calibration: {times: number, distanceM: number},
 *   shootIntervalS: number, lineExtensionM: number, wpmlVersion: string,
 *   missing: string[]}|null}
 */
export function pointCloudWpml(payload, acq) {
  const w = payload?.acquisition?.wpml
  if (!payload?.pointCloud || !w || !acq) return null
  const samplingRate = w.rates[acq.rateKhz] ?? null
  const returnMode = w.returns[acq.returns] ?? null
  const scanningMode = w.scanModes[acq.scanMode] ?? null
  const photoSize = w.photoSizes[acq.photoSize] ?? null
  const missing = []
  if (samplingRate == null) missing.push('rate')
  if (returnMode == null) missing.push('returns')
  if (scanningMode == null) missing.push('scan')
  if (photoSize == null) missing.push('photo')
  return {
    samplingRate,
    returnMode,
    scanningMode,
    photoSize,
    modelColoringEnable: 1,
    imuCalibration: acq.imuCalibration,
    calibration: { ...w.calibration },
    shootIntervalS: w.shootIntervalS,
    lineExtensionM: w.lineExtensionM,
    wpmlVersion: w.wpmlVersion,
    missing,
  }
}

/**
 * The lens mounted (mm), among those the payload takes; its own focal length
 * when the project says none. null for payloads with a fixed lens.
 * @param {any} payload
 * @param {Record<string, any>|null|undefined} tuning payloadTuning[payloadId]
 * @returns {number|null}
 */
export const lensOf = (payload, tuning) =>
  !payload?.lenses
    ? null
    : payload.lenses.includes(tuning?.lensMm)
      ? tuning.lensMm
      : payload.focalLength

/**
 * The payload as it flies with the project's tuning: a camera with the lens
 * mounted (`focalLength`), a LiDAR with its
 * working FOV (effectiveFov) and, when it has acquisition modes, the pulse
 * rate chosen (`maxPrr`, pts/s, for the density estimate) and that rate's
 * altitude ceiling (`maxAglM`, for the warning). Other payloads unchanged.
 * @param {any} payload
 * @param {Record<string, any>|null|undefined} tuning
 */
export function withAcquisition(payload, tuning) {
  const lens = lensOf(payload, tuning)
  if (lens) return lens === payload.focalLength ? payload : { ...payload, focalLength: lens }
  if (payload?.type !== 'lidar') return payload
  const acq = lidarAcquisition(payload, tuning)
  const fov = tuning?.effectiveFov
  if (!acq && !fov) return payload
  return {
    ...payload,
    ...(fov ? { effectiveFov: fov } : {}),
    ...(acq ? { maxPrr: acq.rateKhz * 1000, maxAglM: acq.maxAglM } : {}),
    // how evenly the scan mode spreads the points (lidarPointDensity)
    ...(acq ? { minimumShare: payload.acquisition.minimumShare[acq.scanMode][acq.rateKhz] } : {}),
    // the route of a point-cloud LiDAR depends on the IMU calibration
    ...(acq && payload.pointCloud ? { imuCalibration: acq.imuCalibration } : {}),
  }
}

/**
 * A câmara que o KMZ declara no lugar de um payload que a DJI não lista, para
 * se escrever onde a missão se confere: o nome, o par de enums e se uma
 * missão assim já voou. null quando o ficheiro declara o próprio payload.
 * @param {any} aircraft
 * @param {any} payload
 * @returns {{standIn: string, enums: string, flown: boolean}|null}
 */
export function declaredStandIn(aircraft, payload) {
  const { standIn, wpml, flown } = payloadPair(aircraft, payload)
  if (!standIn || !wpml) return null
  return {
    standIn,
    enums: enumPairText(wpml.payloadEnumValue, wpml.payloadSubEnumValue),
    flown: Boolean(flown),
  }
}

/** Default hardware selection for new projects and failed migrations. */
export const DEFAULT_SELECTION = { aircraftId: 'M3E', payloadId: 'M3E_WIDE' }

// Legacy single-id profiles (pre-T1.1) mapped to aircraft + sole payload.
const LEGACY_DRONE_IDS = {
  M3E: { aircraftId: 'M3E', payloadId: 'M3E_WIDE' },
  M4T: { aircraftId: 'M4T', payloadId: 'M4T_WIDE' },
  M300RTK: { aircraftId: 'M300RTK', payloadId: 'P1' },
  CUSTOM: { aircraftId: 'CUSTOM', payloadId: 'CUSTOM' },
}

/** Um dos nomes por que a aeronave se gravava antes do par aeronave e payload. */
export const isLegacyDroneId = (v) => typeof v === 'string' && Object.hasOwn(LEGACY_DRONE_IDS, v)

/**
 * Normalises any stored hardware selection to a valid pair:
 *  - legacy `droneId` strings (projects saved before T1.1) map to their
 *    aircraft + sole payload;
 *  - `{ aircraftId, payloadId }` objects are validated against the catalog,
 *    with the payload snapped to the aircraft's list when incompatible.
 * Unknown ids fall back to DEFAULT_SELECTION with a console warning — this
 * function never throws, so old saved projects always load.
 */
export function migrateDroneSelection(stored) {
  if (typeof stored === 'string') {
    const hit = LEGACY_DRONE_IDS[stored]
    if (hit) return { ...hit }
    console.warn(`[drones] unknown legacy droneId "${stored}" — using default`)
    return { ...DEFAULT_SELECTION }
  }
  if (stored && typeof stored === 'object') {
    const aircraft = AIRCRAFT[stored.aircraftId]
    if (!aircraft) {
      console.warn(`[drones] unknown aircraftId "${stored.aircraftId}" — using default`)
      return { ...DEFAULT_SELECTION }
    }
    let payloadId = stored.payloadId
    if (!aircraft.payloads.includes(payloadId)) {
      console.warn(
        `[drones] payload "${payloadId}" not available on ${aircraft.id} — using ${aircraft.payloads[0]}`,
      )
      payloadId = aircraft.payloads[0]
    }
    // a posição do payload: só uma que a aeronave tenha; o resto abre em 0
    return withPayloadPosition(
      { aircraftId: aircraft.id, payloadId, rtk: stored.rtk === true },
      stored.payloadPositionIndex,
    )
  }
  return { ...DEFAULT_SELECTION }
}

/**
 * A posição do payload que vale para a aeronave: `value` quando é uma das
 * suas (`payloadPositions`, um subconjunto das que a exportação aceita,
 * PAYLOAD_POSITION_INDEXES), senão 0 — um projecto antigo, um valor mal
 * escrito ou o de uma aeronave com outros suportes abrem no principal.
 * @param {{payloadPositions?: number[]}|null|undefined} aircraft
 * @param {any} value
 */
export function payloadPositionFor(aircraft, value) {
  const positions = aircraft?.payloadPositions ?? [0]
  return Number.isInteger(value) && positions.includes(value) ? value : 0
}

/**
 * A escolha `drone` com a posição do payload: guardada só quando não é 0 e
 * a aeronave a tem (0 é a omissão, e não se escreve, como nos projectos
 * anteriores ao campo).
 * @param {{aircraftId: string, payloadPositionIndex?: number, [key: string]: any}} drone
 * @param {any} value
 */
export function withPayloadPosition(drone, value) {
  const { payloadPositionIndex: _old, ...rest } = drone
  const pos = payloadPositionFor(AIRCRAFT[drone.aircraftId], value)
  return pos === 0 ? rest : { ...rest, payloadPositionIndex: pos }
}

/**
 * Positioning error budget (metres, 1-sigma-ish envelope from the spec
 * sheets) for the selected aircraft, with or without RTK.
 */
export function positioningError(aircraft, rtk = false) {
  const p = aircraft?.positioning ?? {
    gnss: { verticalM: 1, horizontalM: 2 },
    rtk: { verticalM: 0.05, horizontalM: 0.03 },
  }
  return rtk ? { ...p.rtk, mode: 'rtk' } : { ...p.gnss, mode: 'gnss' }
}

/**
 * AGL-ceiling check for payloads with an operational limit (T1.3), e.g. a
 * LiDAR rated to 100 m. With terrain follow the route holds the nominal
 * altitude within +tolerance of the ground, so that envelope is what gets
 * compared; without it the nominal altitude is the height at the reference
 * point (larger deviations over rough ground surface via terrain warnings).
 * Returns { cap, worstAgl } when exceeded, null otherwise.
 */
export function aglCapWarning(
  payload,
  altitudeM,
  { terrainFollowActive = false, toleranceM = 0, routeMaxAglM = null, gainM = 0 } = {},
) {
  const cap = payload?.maxAglM
  if (!cap || !Number.isFinite(altitudeM)) return null
  // o pior caso real: a subida que o corredor de ±30 m impõe com o terreno
  // transversal (`routeMaxAglM`, a maior altura acima do solo da rota) e o
  // ganho da zona de descolagem (M2-T8: com 30°/45° transversais um AGL de
  // 80 m chegava a 97/110 m sem aviso)
  const nominal = terrainFollowActive ? altitudeM + Math.max(0, toleranceM) : altitudeM
  const route = Number.isFinite(routeMaxAglM) ? routeMaxAglM : 0
  const worstAgl = Math.max(nominal, route) + Math.max(0, Number.isFinite(gainM) ? gainM : 0)
  // meio decímetro é o arredondamento das cotas da rota, não altura a mais
  return worstAgl > cap + 0.05 ? { cap, worstAgl } : null
}

/**
 * A altura do aviso do tecto como se escreve: em metros inteiros, ou à décima
 * quando o arredondamento a punha igual ao tecto («300 m, acima de 300 m»).
 * @param {{cap: number, worstAgl: number}} w aglCapWarning
 * @returns {number}
 */
export function worstAglShown({ cap, worstAgl }) {
  const whole = Math.round(worstAgl)
  return whole > cap ? whole : Math.ceil(worstAgl * 10 - 1e-6) / 10
}

/** Um número que passa o limite, como se escreve: nunca igual a ele («120 m excede os 120 m»). */
export const shownOver = (value, cap) =>
  value > cap ? worstAglShown({ cap: Math.round(cap), worstAgl: value }) : Math.round(value)

/**
 * Nominal battery duration (min) for an aircraft+payload combo (T1.4): the
 * per-combo override when one is stored (a heavy payload shortens real
 * endurance), otherwise the aircraft default. Only read when opening legacy
 * projects (batteryByCombo), see src/mission/project.js.
 */
export function batteryMinFor(aircraft, payloadId, overrides = {}) {
  const o = overrides[`${aircraft.id}:${payloadId}`]
  return Number.isFinite(o) && o > 0 ? o : aircraft.batteryMin
}

/**
 * O nome de uma aeronave no ecrã e no que se imprime (preflight, checklist,
 * relatório): a personalizada traduz-se («Personalizada», «Custom»); as do
 * catálogo ficam com o nome do fabricante.
 * @param {{id: string, label: string}|null|undefined} a
 * @param {(key: string) => string} t
 */
export function aircraftLabel(a, t) {
  if (!a) return ''
  return a.id === 'CUSTOM' ? t('cards.aircraftCustom') : a.label
}

/**
 * O nome curto de uma aeronave nos resumos: o código entre parênteses
 * («M3E»), senão o nome sem «DJI».
 * @param {{id: string, label: string}|null|undefined} a
 * @param {(key: string) => string} t
 */
export function aircraftShortLabel(a, t) {
  const label = aircraftLabel(a, t)
  const code = /\(([^)]+)\)\s*$/.exec(label)
  return code ? code[1] : label.replace(/^DJI\s+/, '')
}

/**
 * O nome de um payload no ecrã (o personalizado traduz-se, como a aeronave).
 * @param {{id: string, label: string}|null|undefined} p
 * @param {(key: string) => string} t
 */
export function payloadLabel(p, t) {
  if (!p) return ''
  return p.id === 'CUSTOM' ? t('cards.payloadCustom') : p.label
}

/**
 * O nome de um payload com a lente montada, quando ele aceita várias: no campo
 * tem de estar a do plano.
 * @param {any} p
 * @param {number|null|undefined} lensMm lensOf
 * @param {(key: string) => string} t
 */
export const payloadLensLabel = (p, lensMm, t) =>
  p?.lenses && lensMm ? `${payloadLabel(p, t)} ${lensMm} mm` : payloadLabel(p, t)

/**
 * A descrição de um payload na linha das características (a do personalizado
 * traduz-se; as do catálogo são nomes técnicos do fabricante).
 * @param {{id: string, desc?: string}|null|undefined} p
 * @param {(key: string) => string} t
 */
export function payloadDesc(p, t) {
  if (!p) return ''
  return p.id === 'CUSTOM' ? t('cards.payloadCustomDesc') : (p.desc ?? '')
}

/**
 * Catálogo de presets de missão — tipos de levantamento típicos, cada um com
 * uma combinação recomendada de sobreposições, velocidade, gimbal e dupla
 * grelha. `appliesTo` filtra por tipo de sensor ('camera' | 'lidar');
 * `bands` diz o que a câmara tem de ter além do visível (presetFits);
 * `speedByProfile` afina a velocidade para aeronaves específicas (chaves =
 * ids de AIRCRAFT). Os textos são bilingues ({ pt, en }) e resolvidos na
 * interface. Lista expansível — basta acrescentar entradas.
 */
export const MISSION_PRESETS = [
  {
    id: 'ortho-quality',
    appliesTo: 'camera',
    name: { pt: 'Ortomosaico 2D · Qualidade', en: '2D Orthomosaic · Quality' },
    desc: {
      pt: 'Cartografia de referência: 80/70% de sobreposição, gimbal a nadir.',
      en: 'Reference mapping: 80/70% overlap, nadir gimbal.',
    },
    values: { frontOverlap: 80, sideOverlap: 70, speed: 8, gimbalPitch: -90, crosshatch: false },
    speedByProfile: { M300RTK: 7 },
  },
  {
    id: 'ortho-fast',
    appliesTo: 'camera',
    name: { pt: 'Ortomosaico 2D · Rápido', en: '2D Orthomosaic · Fast' },
    desc: {
      pt: 'Reconhecimento expedito: 70/60%, velocidade alta.',
      en: 'Quick reconnaissance: 70/60% overlap, high speed.',
    },
    values: { frontOverlap: 70, sideOverlap: 60, speed: 10, gimbalPitch: -90, crosshatch: false },
  },
  {
    id: 'model-3d',
    appliesTo: 'camera',
    name: { pt: 'Modelo 3D · Dupla grelha', en: '3D Model · Crosshatch' },
    desc: {
      pt: 'Reconstrução 3D: dupla grelha perpendicular com câmara oblíqua a −60°.',
      en: '3D reconstruction: perpendicular crosshatch with the camera at −60°.',
    },
    values: { frontOverlap: 80, sideOverlap: 75, speed: 6, gimbalPitch: -60, crosshatch: true },
  },
  {
    id: 'multispectral',
    appliesTo: 'camera',
    // as câmaras do catálogo são RGB ou térmicas: só para a personalizada
    bands: 'multispectral',
    name: { pt: 'Multiespectral · Agricultura', en: 'Multispectral · Agriculture' },
    desc: {
      pt: '80/80% e voo lento; fotografar o painel radiométrico e voar perto do meio-dia solar.',
      en: '80/80% overlap and slow flight; photograph the radiometric panel and fly near solar noon.',
    },
    values: { frontOverlap: 80, sideOverlap: 80, speed: 5, gimbalPitch: -90, crosshatch: false },
  },
  {
    id: 'lidar-standard',
    appliesTo: 'lidar',
    name: { pt: 'LiDAR · Standard', en: 'LiDAR · Standard' },
    desc: {
      pt: 'Levantamento LiDAR corrente: 50% de sobreposição lateral a 5 m/s.',
      en: 'Standard LiDAR survey: 50% side overlap at 5 m/s.',
    },
    values: { sideOverlap: 50, speed: 5, gimbalPitch: -90, crosshatch: false },
  },
  {
    id: 'lidar-dense',
    appliesTo: 'lidar',
    name: { pt: 'LiDAR · Denso', en: 'LiDAR · Dense' },
    desc: {
      pt: 'Nuvem densa (vegetação/detalhe): 70% lateral a 4 m/s.',
      en: 'Dense point cloud (vegetation/detail): 70% side overlap at 4 m/s.',
    },
    values: { sideOverlap: 70, speed: 4, gimbalPitch: -90, crosshatch: false },
  },
]

/**
 * Um preset serve ao payload: o tipo de sensor e, se o pede, as bandas. O que
 * a câmara personalizada tem só o piloto sabe, e a ela oferecem-se todos.
 * @param {{appliesTo: string, bands?: string}} preset
 * @param {string} kind 'camera' | 'lidar' | …
 * @param {{type?: string, bands?: string[]}|null|undefined} payload
 */
export const presetFits = (preset, kind, payload) =>
  preset.appliesTo === kind &&
  (!preset.bands || payload?.type === 'custom' || Boolean(payload?.bands?.includes(preset.bands)))

/**
 * Valores iniciais do sensor custom (câmara manual ou LiDAR por FOV).
 *
 * A óptica de omissão é a da câmara do Mavic 3E (o painel di-lo). Os enums
 * WPML — a aeronave e a câmara que o KMZ declara ao Pilot 2 — NÃO têm
 * omissão: nasciam em 60 e 50, o M300 RTK e a Zenmuse P1, num grupo
 * fechado do painel, e uma missão exportada com «Personalizado» abria no
 * comando como M300 + P1 sem ninguém o ter escolhido. Ficam por declarar
 * (null) até o operador os escolher, e `enumsConfirmed` regista essa
 * escolha: sem ela a exportação recusa (customEnumsStatus, missionWpml).
 */
export const DEFAULT_CUSTOM_SENSOR = {
  mode: 'camera', // 'camera' | 'lidar'
  sensorWidth: 17.3,
  sensorHeight: 13.0,
  focalLength: 12.2,
  imageWidth: 5280,
  fov: 70, // abertura total do feixe LiDAR, em graus
  droneEnumValue: null,
  droneSubEnumValue: null,
  payloadEnumValue: null,
  payloadSubEnumValue: null,
  enumsConfirmed: false,
}

/**
 * Aeronaves que o KMZ pode declarar com a aeronave «Personalizado», pelo
 * nome: `type` e `sub_type` da tabela «Enumeration Values of Aircraft, RC
 * and Dock» da página de suporte de produtos do Cloud API da DJI (lida em
 * 2026-12-18). Só as que voam com o Pilot 2 num comando; as de doca e as
 * que faltam escrevem-se à mão («Outra»).
 */
export const DECLARED_AIRCRAFT = [
  { id: 'M3E', label: 'Mavic 3E', value: 77, sub: 0 },
  { id: 'M3T', label: 'Mavic 3T', value: 77, sub: 1 },
  { id: 'M4E', label: 'Matrice 4E', value: 99, sub: 0 },
  { id: 'M4T', label: 'Matrice 4T', value: 99, sub: 1 },
  { id: 'M30', label: 'Matrice 30', value: 67, sub: 0 },
  { id: 'M30T', label: 'Matrice 30T', value: 67, sub: 1 },
  { id: 'M300', label: 'Matrice 300 RTK', value: 60, sub: 0 },
  { id: 'M350', label: 'Matrice 350 RTK', value: 89, sub: 0 },
  { id: 'M400', label: 'Matrice 400', value: 103, sub: 0 },
]

/**
 * Câmaras que o KMZ pode declarar com o payload «Personalizado», pelo nome:
 * o `type` de «Enumeration Values of Camera» da mesma página. A Zenmuse P1
 * não está nessa tabela: 50/1 é o que 15 KMZ escritos pelo Pilot 2 num M300
 * trazem (ver PAYLOADS.P1).
 */
export const DECLARED_CAMERAS = [
  { id: 'M3E', label: 'Mavic 3E Camera', value: 66, sub: 0 },
  { id: 'M3T', label: 'Mavic 3T Camera', value: 67, sub: 0 },
  { id: 'M4E', label: 'Matrice 4E Camera', value: 88, sub: 0 },
  { id: 'M4T', label: 'Matrice 4T Camera', value: 89, sub: 0 },
  { id: 'M30', label: 'Matrice 30 Camera', value: 52, sub: 0 },
  { id: 'M30T', label: 'Matrice 30T Camera', value: 53, sub: 0 },
  { id: 'H20', label: 'Zenmuse H20', value: 42, sub: 0 },
  { id: 'H20T', label: 'Zenmuse H20T', value: 43, sub: 0 },
  { id: 'H20N', label: 'Zenmuse H20N', value: 61, sub: 0 },
  { id: 'H30', label: 'Zenmuse H30', value: 82, sub: 0 },
  { id: 'H30T', label: 'Zenmuse H30T', value: 83, sub: 0 },
  { id: 'P1', label: 'Zenmuse P1', value: 50, sub: 1 },
]

/** Enum WPML válido: inteiro não negativo. */
const isEnum = (v) => Number.isInteger(v) && v >= 0

/**
 * A entrada da lista com este par (enum, sub-enum), ou null. Um sub-enum
 * por declarar conta como 0, o que os projectos antigos escreviam.
 * @param {Array<{id: string, label: string, value: number, sub: number}>} list
 * @param {any} value
 * @param {any} sub
 */
export function declaredEntry(list, value, sub) {
  if (!isEnum(value)) return null
  const s = isEnum(sub) ? sub : 0
  return list.find((e) => e.value === value && e.sub === s) ?? null
}

/** «77/0»: o par como vai para o ficheiro, para o que não está nas listas. */
const enumPairText = (value, sub) => `${value}/${isEnum(sub) ? sub : 0}`

/**
 * O que o KMZ declara ao Pilot 2 com um payload (e uma aeronave)
 * «Personalizado», e se o operador já o escolheu. null quando o payload é
 * de catálogo: aí os enums são os do catálogo e não há nada a declarar.
 *
 * `ok` só com tudo o que é preciso escrito e a escolha confirmada
 * (`enumsConfirmed`). Um projecto gravado antes desta regra traz os enums
 * (60 e 50, as omissões de então) sem a confirmação: fica por confirmar,
 * porque não se distingue um M300 + P1 escolhido de uma omissão em que
 * ninguém tocou.
 * @param {{id?: string}|null|undefined} aircraft
 * @param {{type?: string}|null|undefined} payload
 * @param {Record<string, any>|null|undefined} custom
 * @returns {{needsAircraft: boolean, aircraftSet: boolean, payloadSet: boolean,
 *   confirmed: boolean, ok: boolean, aircraftName: string|null,
 *   payloadName: string|null}|null}
 */
export function customEnumsStatus(aircraft, payload, custom) {
  if (payload?.type !== 'custom') return null
  const c = custom ?? {}
  const needsAircraft = aircraft?.id === 'CUSTOM'
  const aircraftSet = !needsAircraft || isEnum(c.droneEnumValue)
  const payloadSet = isEnum(c.payloadEnumValue)
  const confirmed = c.enumsConfirmed === true
  const aircraftName =
    needsAircraft && isEnum(c.droneEnumValue)
      ? (declaredEntry(DECLARED_AIRCRAFT, c.droneEnumValue, c.droneSubEnumValue)?.label ??
        enumPairText(c.droneEnumValue, c.droneSubEnumValue))
      : null
  const payloadName = payloadSet
    ? (declaredEntry(DECLARED_CAMERAS, c.payloadEnumValue, c.payloadSubEnumValue)?.label ??
      enumPairText(c.payloadEnumValue, c.payloadSubEnumValue))
    : null
  return {
    needsAircraft,
    aircraftSet,
    payloadSet,
    confirmed,
    ok: aircraftSet && payloadSet && confirmed,
    aircraftName,
    payloadName,
  }
}

/**
 * O sensor custom com `patch` aplicado e a confirmação actualizada: mexer
 * numa das escolhas do painel confirma o par à vista, desde que não falte
 * nenhuma das que esta aeronave precisa (a câmara sempre; a aeronave, na
 * «Personalizado»).
 * @param {Record<string, any>} custom
 * @param {Record<string, any>} patch
 * @param {boolean} needsAircraft
 * @returns {Record<string, any>}
 */
export function declareEnums(custom, patch, needsAircraft) {
  const next = { ...custom, ...patch }
  return {
    ...next,
    enumsConfirmed:
      isEnum(next.payloadEnumValue) && (!needsAircraft || isEnum(next.droneEnumValue)),
  }
}

/**
 * Os enums do sensor custom lidos de um projecto: só inteiros não negativos
 * (o resto fica por declarar) e a confirmação só quando é `true` e não
 * falta nenhum enum. O resto do objecto passa tal qual.
 * @param {Record<string, any>} custom
 * @returns {Record<string, any>}
 */
export function normalizeCustomEnums(custom) {
  const e = (v) => (isEnum(v) ? v : null)
  const payloadEnumValue = e(custom.payloadEnumValue)
  return {
    ...custom,
    droneEnumValue: e(custom.droneEnumValue),
    droneSubEnumValue: e(custom.droneSubEnumValue),
    payloadEnumValue,
    payloadSubEnumValue: e(custom.payloadSubEnumValue),
    enumsConfirmed: custom.enumsConfirmed === true && payloadEnumValue != null,
  }
}

/**
 * A escolha `drone` com outra aeronave: fica o payload, se a nova o monta,
 * senão o primeiro dela do mesmo tipo, geofísico ou não (#135; o cartão 1
 * da área e o seleccionador dos outros modos usam-na); e fica a posição do
 * payload, se a nova tem esse suporte, senão volta a 0.
 * @param {{aircraftId: string, payloadId: string, payloadPositionIndex?: number}} drone
 * @param {string} aircraftId
 */
export function droneForAircraft(drone, aircraftId) {
  const a = AIRCRAFT[aircraftId]
  return withPayloadPosition(
    {
      ...drone,
      aircraftId: a.id,
      payloadId: a.payloads.includes(drone.payloadId)
        ? drone.payloadId
        : (payloadsOfKind(a, isGeophysical(PAYLOADS[drone.payloadId]))[0] ?? a.payloads[0]),
    },
    drone.payloadPositionIndex,
  )
}

/**
 * Sensores geofísicos (#135): voam-se no modo «Geofísica» (o magnetómetro
 * hoje; o espectrómetro de radiação gama depois), os outros nos restantes
 * modos. A lista de payloads de cada modo mostra só os do seu tipo.
 * @param {{type?: string}|null|undefined} payload
 */
export const isGeophysical = (payload) => sensorCaps(payload?.type).geophysical

/**
 * Os payloads de uma aeronave do tipo pedido.
 * @param {{payloads?: string[]}|null|undefined} aircraft
 * @param {boolean} geo
 * @returns {string[]}
 */
export function payloadsOfKind(aircraft, geo) {
  return (aircraft?.payloads ?? []).filter((pid) => isGeophysical(PAYLOADS[pid]) === geo)
}

/** As aeronaves que montam um payload do tipo pedido. @param {boolean} geo */
export function aircraftOfKind(geo) {
  return Object.values(AIRCRAFT).filter((a) => payloadsOfKind(a, geo).length > 0)
}

/**
 * A escolha com um payload do tipo pedido: a mesma, se já é desse tipo;
 * senão o lembrado (o último desse tipo), se a aeronave o monta, ou o
 * primeiro dela desse tipo; e, se a aeronave não monta nenhum, a primeira
 * que monta o lembrado, ou a primeira que monta um desse tipo.
 * @param {{aircraftId: string, payloadId: string, payloadPositionIndex?: number}} drone
 * @param {boolean} geo
 * @param {string|null} [remembered]
 * @returns {{aircraftId: string, payloadId: string, payloadPositionIndex?: number}}
 */
export function droneOfKind(drone, geo, remembered = null) {
  if (isGeophysical(PAYLOADS[drone.payloadId]) === geo) return drone
  const kinds = aircraftOfKind(geo)
  let a = AIRCRAFT[drone.aircraftId]
  if (payloadsOfKind(a, geo).length === 0)
    a = kinds.find((x) => remembered && x.payloads.includes(remembered)) ?? kinds[0]
  const options = payloadsOfKind(a, geo)
  const payloadId = remembered && options.includes(remembered) ? remembered : options[0]
  return /** @type {{aircraftId: string, payloadId: string, payloadPositionIndex?: number}} */ (
    withPayloadPosition({ ...drone, aircraftId: a.id, payloadId }, drone.payloadPositionIndex)
  )
}
