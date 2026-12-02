using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using BluetoothManager;
using ConnectivityConstants;
using OpenBike;
using WahooDirconManager;

namespace FunctionsManager;

public class MyWhoosh
{
	public static ConnectedDevicesData ConnectedDevicesData;

	private static BluetoothProgram program;

	private static WahooProgram dirconManager;

	private static OpenBikeManager obcManager;

	public static void BT_AllBTDevices()
	{
		if (program != null)
		{
			program.BT_ListAllBTDevices();
		}
	}

	public static void BT_DisconnectId([MarshalAs(UnmanagedType.LPStr)] string id)
	{
		if (program != null)
		{
			program.BT_DisconnectById(id);
		}
	}

	public static void BT_RegisterDelegates(DelegateCallbacks.LogCallBackDelegate loggerCallback_, DelegateCallbacks.ConnectDelegate connectCallback_, DelegateCallbacks.DisconnectDelegate disconnectCallback_, DelegateCallbacks.SteerModeInput steerModeCallBack_, DelegateCallbacks.WahooANTDelegate wahooAntCallback_, DelegateCallbacks.ConnectivityDataInput connectedDeviceDelegate_, DelegateCallbacks.CycplusBC2Delegete bC2Delegete)
	{
		DelegateCallbacks.LoggerCallback = loggerCallback_;
		DelegateCallbacks.ConnectCallback = connectCallback_;
		DelegateCallbacks.DisconnectCallback = disconnectCallback_;
		DelegateCallbacks.SteerModeCallBack = steerModeCallBack_;
		DelegateCallbacks.WahooANTCallback = wahooAntCallback_;
		DelegateCallbacks.ConnectivityCallBack = connectedDeviceDelegate_;
		DelegateCallbacks.BC2Delegete = bC2Delegete;
		ConnectedDevicesData = default(ConnectedDevicesData);
	}

	public static void BT_DeregisterDelegates()
	{
		DelegateCallbacks.LoggerCallback = null;
		DelegateCallbacks.ConnectCallback = null;
		DelegateCallbacks.DisconnectCallback = null;
		DelegateCallbacks.SteerModeCallBack = null;
		DelegateCallbacks.WahooANTCallback = null;
		DelegateCallbacks.ConnectivityCallBack = null;
	}

	public static void BT_InitBluetoothManager()
	{
		program = new BluetoothProgram();
	}

	public static bool BT_GetModuleState()
	{
		return program.IsBluetoothEnabled();
	}

	public static void BT_LoadSaveFile(IntPtr pointer, int size)
	{
		if (pointer != IntPtr.Zero && size > 0)
		{
			List<DeviceInformationStruct> list = new List<DeviceInformationStruct>();
			int num = Marshal.SizeOf(typeof(DeviceInformationStruct));
			for (int i = 0; i < size; i++)
			{
				IntPtr ptr = new IntPtr(pointer.ToInt64() + i * num);
				DeviceInformationStruct item = (DeviceInformationStruct)Marshal.PtrToStructure(ptr, typeof(DeviceInformationStruct));
				list.Add(item);
			}
			program.LoadSaveFile(list.ToArray());
		}
	}

	public static void BT_UpdateFeatures(ConnectivityFeatures _features)
	{
		program.BT_UpdateFeatures(_features);
	}

	public static void BT_UpdateMultiplier(WhooshTrainerMultiplierStruct _multiplier)
	{
		program.BT_UpdateMultiplier(_multiplier);
	}

	public static void BT_UpdateSlots(PairedAvailableSlots _availableSlots)
	{
		program.BT_UpdateSlots(_availableSlots);
	}

	public static readonly void BT_SetWhooshTrainerParams([In] ref WhooshTrainerMultiplierStruct multiplier)
	{
		program.SetWhooshTrainerParams(multiplier);
	}

	public static void BT_OnPairWidgetOpen()
	{
		program.OnPairWidgetOpen();
	}

	public static void BT_OnPairWidgetClose()
	{
		program.OnPairWidgetClose();
	}

	public static void BT_StartScanning(EDeviceTypeEnum deviceType)
	{
		program.StartScan(deviceType);
	}

	public static void BT_ReScanDevices(EDeviceTypeEnum deviceType)
	{
	}

	public static void BT_StopScanning()
	{
		program.StopScan();
	}

	public static int BT_GetScannedDevicesList(out DeviceInformationStruct[] devices)
	{
		devices = program.GetAllScannedDevices().ToArray();
		return devices.Length;
	}

	public static int BT_GetConnectedDevicesList(out DeviceInformationStruct[] devices)
	{
		devices = program.GetConnectedDevicesList().ToArray();
		return devices.Length;
	}

	public static readonly void BT_ConnectToDevice([In] ref DeviceInformationStruct deviceInfo)
	{
		program.ConnectDevice(deviceInfo);
	}

	public static void BT_DisconnectTheDevice(EDeviceTypeEnum deviceType, EHardwareProtocolType hardwareProtocolType)
	{
		program.DisconnectDevice(deviceType, hardwareProtocolType);
	}

	public static bool BT_IsDeviceConnected(EDeviceTypeEnum deviceType)
	{
		return program.IsDeviceConnected(deviceType);
	}

	public static void BT_WriteGrade(float gradeValue, float coefficientResistance)
	{
		program.WriteGrade(gradeValue, coefficientResistance);
	}

	public static void BT_ResetRowingHardware()
	{
		program.ResetRowingHardware();
	}

	public static void BT_StartScanningAll()
	{
		program.StartScanningAll();
	}

	public static void BT_WriteZeroGrade(EDeviceTypeEnum deviceType)
	{
		program.WriteZeroGrade(deviceType);
	}

	public static void BT_StopScanningAll()
	{
		program.StopScanningAll();
	}

	public static void BT_DisconnectAll()
	{
		program.DisconnectAllSensors();
	}

	public static float BT_GetPower()
	{
		return program.GetPower();
	}

	public static float BT_GetCadence()
	{
		return program.GetCadence();
	}

	public static float BT_GetHeart()
	{
		return program.GetHeart();
	}

	public static float BT_GetSpeed()
	{
		return program.GetSpeed();
	}

	public static float BT_GetSecondaryPower()
	{
		return program.GetSecondaryPower();
	}

	public static float BT_GetSecondaryCadence()
	{
		return program.GetSecondaryCadence();
	}

	public static void BT_GetSpeedData(out SpeedSensorDataStruct speedData)
	{
		speedData = program.GetSpeedData();
	}

	public static void BT_DisconnectOnExit()
	{
		program.DisconnectOnExit();
		program = null;
	}

	public static bool BT_IsSteerModeSupported()
	{
		return BluetoothProgram.isSteerModeAvailable;
	}

	public static void BT_SetTreadmillSpeed(float speed)
	{
		program.SetMillSpeed(speed);
	}

	public static void BT_TreadmillSpeedStep(bool isUp, bool isHigh)
	{
		program.StepTreadmillSpeed(isUp, isHigh);
	}

	public static void BT_SetTreadmillGrade(float grade)
	{
		program.SetMillGrade(grade);
	}

	public static void BT_TreadmillGradeStep(bool isUp, bool isHigh)
	{
		program.StepTreadmillGrade(isUp, isHigh);
	}

	public static void BT_TreadmillLateralStep(bool isRight)
	{
	}

	public static bool BT_CheckSpinDown()
	{
		return program.CheckSpinDown();
	}

	public static void BT_RequestSpinDown()
	{
		program.RequestSpinDown();
	}

	public static void BT_GetCalibrationData(out CalibrationData cd)
	{
		cd = program.GetCalibrationData();
	}

	public static void BT_SetCalibrationState(bool state)
	{
		program.SetCalibrationState(state);
	}

	public static bool BT_GetCalibrationState()
	{
		return program.GetCalibrationState();
	}

	public static bool BT_CheckERGMode()
	{
		return program.CheckERGMode();
	}

	public static bool BT_GetERGModeState()
	{
		return program.GetERGModeState();
	}

	public static void BT_SetERGModeState(bool state)
	{
		program.SetERGModeState(state);
	}

	public static void BT_SetERGPower(int power)
	{
		program.SetERGPower(power);
	}

	public static readonly void BT_OnDeviceConnectedAtProtocol([In] ref DeviceInformationStruct deviceInfo)
	{
		program.BT_OnDeviceConnectedAtProtocol(deviceInfo);
	}

	public static void BT_CheckControlViaAnt()
	{
		program.BT_CheckControlViaAnt();
	}

	public static void WD_RegisterDelegates(DelegateCallbacks.LogCallBackDelegate loggerCallback_, DelegateCallbacks.ConnectDelegate connectCallback_, DelegateCallbacks.DisconnectDelegate disconnectCallback_, DelegateCallbacks.SteerModeInput steerModeCallback_, DelegateCallbacks.ConnectivityDataInput connectedDeviceDelegate_)
	{
		DelegateCallbacks.LoggerCallback = loggerCallback_;
		DelegateCallbacks.ConnectCallback = connectCallback_;
		DelegateCallbacks.DisconnectCallback = disconnectCallback_;
		DelegateCallbacks.SteerModeCallBack = steerModeCallback_;
		DelegateCallbacks.ConnectivityCallBack = connectedDeviceDelegate_;
		ConnectedDevicesData = default(ConnectedDevicesData);
	}

	public static void WD_InitWahooDirconManager()
	{
		dirconManager = new WahooProgram();
	}

	public static bool WD_GetNetworkState()
	{
		return dirconManager.GetModuleState();
	}

	public static void WD_UpdateFeatures(ConnectivityFeatures _features)
	{
		dirconManager.WFTNP_UpdateFeatures(_features);
	}

	public static void WD_UpdateMultiplier(WhooshTrainerMultiplierStruct _multiplier)
	{
		dirconManager.WFTNP_UpdateMultiplier(_multiplier);
	}

	public static void WD_UpdateSlots(PairedAvailableSlots _availableSlots)
	{
		dirconManager.WFTNP_UpdateSlots(_availableSlots);
	}

	public static void WD_LoadSaveFile(IntPtr pointer, int size)
	{
		if (pointer != IntPtr.Zero && size > 0)
		{
			List<DeviceInformationStruct> list = new List<DeviceInformationStruct>();
			int num = Marshal.SizeOf(typeof(DeviceInformationStruct));
			for (int i = 0; i < size; i++)
			{
				IntPtr ptr = new IntPtr(pointer.ToInt64() + i * num);
				DeviceInformationStruct item = (DeviceInformationStruct)Marshal.PtrToStructure(ptr, typeof(DeviceInformationStruct));
				list.Add(item);
			}
			dirconManager.LoadSaveFile(list.ToArray());
		}
	}

	public static void WD_OnPairWidgetOpen()
	{
		dirconManager.OnPairWidgetOpen();
	}

	public static void WD_OnPairWidgetClose()
	{
		dirconManager.OnPairWidgetClose();
	}

	public static void WD_StartScanning(EDeviceTypeEnum deviceType)
	{
		dirconManager.StartScan(deviceType);
	}

	public static void WD_ReScanDevices()
	{
	}

	public static void WD_StopScanning()
	{
		dirconManager.StopScan();
	}

	public static int WD_GetScannedDevicesList(out DeviceInformationStruct[] devices)
	{
		devices = dirconManager.GetAllScannedDevices().ToArray();
		return devices.Length;
	}

	public static int WD_GetConnectedDevicesList(out DeviceInformationStruct[] devices)
	{
		devices = dirconManager.GetConnectedDevicesList().ToArray();
		return devices.Length;
	}

	public static readonly void WD_ConnectToDevice([In] ref DeviceInformationStruct deviceInfo)
	{
		Type typeFromHandle = typeof(EDeviceTypeEnum);
		EDeviceTypeEnum deviceType = deviceInfo.deviceType;
		EDeviceTypeEnum deviceType2 = (EDeviceTypeEnum)Enum.Parse(typeFromHandle, deviceType.ToString());
		dirconManager.ConnectDevice(deviceType2, deviceInfo);
	}

	public static void WD_DisconnectTheDevice(EDeviceTypeEnum deviceType, EHardwareProtocolType hardwareProtocolType)
	{
		dirconManager.DisconnectDevice(deviceType, hardwareProtocolType);
	}

	public static bool WD_IsDeviceConnected(EDeviceTypeEnum deviceType)
	{
		return dirconManager.IsDeviceConnected(deviceType);
	}

	public static void WD_WriteGrade(float gradeValue, float coefficientResistance)
	{
		dirconManager.WriteGrade(gradeValue, coefficientResistance);
	}

	public static void WD_StartScanningAll()
	{
		dirconManager.StartScanningAll();
	}

	public static void WD_WriteZeroGrade(EDeviceTypeEnum deviceType)
	{
		dirconManager.WriteZeroGrade(deviceType);
	}

	public static void WD_StopScanningAll()
	{
		dirconManager.StopScanningAll();
	}

	public static void WD_DisconnectAll()
	{
		dirconManager.DisconnectAllSensors();
	}

	public static float WD_GetPower()
	{
		return dirconManager.GetPower();
	}

	public static float WD_GetCadence()
	{
		return dirconManager.GetCadence();
	}

	public static float WD_GetHeart()
	{
		return dirconManager.GetHeart();
	}

	public static float WD_GetSpeed()
	{
		return dirconManager.GetSpeed();
	}

	public static float WD_GetSecondaryPower()
	{
		return dirconManager.GetPower();
	}

	public static float WD_GetSecondaryCadence()
	{
		return dirconManager.GetCadence();
	}

	public static void WD_GetSpeedData(out SpeedSensorDataStruct speedData)
	{
		speedData = dirconManager.GetSpeedData();
	}

	public static void WD_DisconnectOnExit()
	{
		dirconManager.DisconnectOnExit();
		dirconManager = null;
	}

	public static readonly void WD_SetWhooshTrainerParams([In] ref WhooshTrainerMultiplierStruct multiplier)
	{
		dirconManager.SetWhooshTrainerParams(multiplier);
	}

	public static void OBC_Initialize(DelegateCallbacks.OpenBikeDataDelegate openBikeDataDelegate)
	{
		obcManager = new OpenBikeManager();
		obcManager.OBM_Initialize();
		DelegateCallbacks.OpenBikeDataCallback = openBikeDataDelegate;
	}

	public static void OBC_StartScan()
	{
		obcManager.OBM_StartScan();
	}

	public static void OBC_StopScan()
	{
		obcManager.OBM_StopScan();
	}

	public static bool WD_CheckSpinDown()
	{
		return dirconManager.CheckSpinDown();
	}

	public static void WD_RequestSpinDown()
	{
		dirconManager.RequestSpinDown();
	}

	public static void WD_GetCalibrationData(out CalibrationData cd)
	{
		cd = dirconManager.GetCalibrationData();
	}

	public static void WD_SetCalibrationState(bool state)
	{
		dirconManager.SetCalibrationState(state);
	}

	public static bool WD_GetCalibrationState()
	{
		return dirconManager.GetCalibrationState();
	}

	public static bool WD_CheckERGMode()
	{
		return dirconManager.CheckERGMode();
	}

	public static bool WD_GetERGModeState()
	{
		return dirconManager.GetERGModeState();
	}

	public static void WD_SetERGModeState(bool state)
	{
		dirconManager.SetERGModeState(state);
	}

	public static void WD_SetERGPower(int power)
	{
		dirconManager.SetERGPower(power);
	}

	public static readonly void WD_OnDeviceConnectedAtProtocol([In] ref DeviceInformationStruct deviceInfo)
	{
		dirconManager.WFTNP_OnDeviceConnectedAtProtocol(deviceInfo);
	}

	public static bool WD_GetDirconServiceAvailability()
	{
		return dirconManager.GetBonjourService();
	}

	public static void WD_InstallDirconServiceAsync([MarshalAs(UnmanagedType.LPStr)] string DirconnstallerPath)
	{
		dirconManager.InstallDirconService(DirconnstallerPath);
	}
}
