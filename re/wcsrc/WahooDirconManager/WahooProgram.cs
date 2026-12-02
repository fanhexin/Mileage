using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.ServiceProcess;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Timers;
using Bonjour;
using ConnectivityConstants;
using WahooDirconDevice;

namespace WahooDirconManager;

public class WahooProgram
{
	public bool isBonjourEnabled;

	private DNSSDEventManager eventManager;

	private DNSSDService mainService;

	private DNSSDService browser;

	private DNSSDService resolver;

	public Dictionary<string, ResolveData> services;

	private Dictionary<string, string> scannedList;

	public Dictionary<ulong, DirconSensor> deviceList;

	public Dictionary<EDeviceTypeEnum, DirconSensor> pairedList;

	public Dictionary<EDeviceTypeEnum, DeviceInformationStruct> autoConnectDeviceList;

	private System.Timers.Timer tickerTimer;

	public List<Task> sensorTasks;

	private EScanMechanism scanMechanism;

	public EDeviceTypeEnum scanDeviceType;

	public bool autoConnect;

	public bool autoConnectPower;

	public bool autoConnectCadence;

	public bool autoConnectControllable;

	public bool autoConnectHeart;

	public bool isDisconnectAllSensorsRequested;

	public bool isApplicationQuitRequested;

	public bool isWidgetInitialized;

	public bool WFTNP_IsScanning;

	private static int isConnectRequested;

	public ConnectivityFeatures features;

	public WhooshTrainerMultiplierStruct multiplier;

	public PairedAvailableSlots availableSlots;

	private const string DIRCON_SERVICE_NAME = "bonjoursdksetup.exe";

	private const string FIREWALL_CMD_PARAM = "/k";

	private const string FIREWALL_CMD_ARGS = "Netsh advfirewall set allprofile state off";

	private const string FIREWALL_ADMIN_MODE_ARG = "runas";

	private const string CMD_ROOT = "%SystemRoot%";

	private const string CMD_PATH = "\\System32\\cmd.exe";

	public WahooProgram()
	{
		deviceList = new Dictionary<ulong, DirconSensor>();
		pairedList = new Dictionary<EDeviceTypeEnum, DirconSensor>();
		autoConnectDeviceList = new Dictionary<EDeviceTypeEnum, DeviceInformationStruct>();
		scannedList = new Dictionary<string, string>();
		services = new Dictionary<string, ResolveData>();
		sensorTasks = new List<Task>();
		isDisconnectAllSensorsRequested = false;
		isApplicationQuitRequested = false;
		isBonjourEnabled = GetNetworkState();
		if (isBonjourEnabled)
		{
			WFTNP_Init();
		}
		features = default(ConnectivityFeatures);
		multiplier = default(WhooshTrainerMultiplierStruct);
		availableSlots = default(PairedAvailableSlots);
		AppDomain.CurrentDomain.UnhandledException += delegate(object s, UnhandledExceptionEventArgs e)
		{
			Log($"[WindowsConnectivity] [DirCon] FATAL: {e.ExceptionObject}");
		};
		TaskScheduler.UnobservedTaskException += delegate(object s, UnobservedTaskExceptionEventArgs e)
		{
			Log($"[WindowsConnectivity] [DirCon] Unobserved task: {e.Exception}");
		};
	}

	private bool GetNetworkState()
	{
		ServiceController[] array = ServiceController.GetServices();
		ServiceController[] array2 = array;
		foreach (ServiceController serviceController in array2)
		{
			if (serviceController.ServiceName == "Bonjour Service" && serviceController.Status == ServiceControllerStatus.Running)
			{
				return true;
			}
		}
		return false;
	}

	public bool GetModuleState()
	{
		return isBonjourEnabled;
	}

	public void WFTNP_UpdateFeatures(ConnectivityFeatures _features)
	{
		features = _features;
	}

	public void WFTNP_UpdateMultiplier(WhooshTrainerMultiplierStruct _multiplier)
	{
		multiplier = _multiplier;
	}

	public void WFTNP_UpdateSlots(PairedAvailableSlots _availableSlots)
	{
		availableSlots = _availableSlots;
	}

	public void LoadSaveFile(DeviceInformationStruct[] loadedDevices)
	{
		if (loadedDevices == null || loadedDevices.Length == 0)
		{
			return;
		}
		for (int i = 0; i < loadedDevices.Length; i++)
		{
			DeviceInformationStruct value = loadedDevices[i];
			if (!string.IsNullOrEmpty(value.deviceUuid) && value.hardwareProtocolType == EHardwareProtocolType.E_ProtocolNetwork)
			{
				autoConnect = true;
				if (value.deviceType == EDeviceTypeEnum.E_PowerSource)
				{
					autoConnectDeviceList.Add(EDeviceTypeEnum.E_PowerSource, value);
					autoConnectPower = true;
				}
				else if (value.deviceType == EDeviceTypeEnum.E_Cadence)
				{
					autoConnectDeviceList.Add(EDeviceTypeEnum.E_Cadence, value);
					autoConnectCadence = true;
				}
				else if (value.deviceType == EDeviceTypeEnum.E_Controllable)
				{
					autoConnectDeviceList.Add(EDeviceTypeEnum.E_Controllable, value);
					autoConnectControllable = true;
				}
				else if (value.deviceType == EDeviceTypeEnum.E_HeartRate)
				{
					autoConnectDeviceList.Add(EDeviceTypeEnum.E_HeartRate, value);
					autoConnectHeart = true;
				}
			}
		}
	}

	public void OnPairWidgetOpen()
	{
		isWidgetInitialized = true;
		isDisconnectAllSensorsRequested = false;
		isApplicationQuitRequested = false;
		if (isBonjourEnabled)
		{
			if (tickerTimer == null && features.IsDevelopment)
			{
				tickerTimer = new System.Timers.Timer(1000.0);
				tickerTimer.Elapsed += Ticker;
				tickerTimer.Start();
			}
			if (autoConnect && autoConnectPower && autoConnectDeviceList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && autoConnectDeviceList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value) && value.hardwareProtocolType == EHardwareProtocolType.E_ProtocolNetwork)
			{
				WFTNP_StartScan();
			}
		}
	}

	public void OnPairWidgetClose()
	{
	}

	public void StartScan(EDeviceTypeEnum deviceType)
	{
		scanDeviceType = deviceType;
		isDisconnectAllSensorsRequested = false;
		StartScanningAll();
		autoConnect = false;
		autoConnectPower = false;
		autoConnectCadence = false;
		autoConnectControllable = false;
		autoConnectHeart = false;
	}

	public void StartScanningAll()
	{
		isDisconnectAllSensorsRequested = false;
		scannedList.Clear();
		services.Clear();
		WFTNP_StartScan();
	}

	public void StopScan()
	{
		scanDeviceType = EDeviceTypeEnum.E_DeviceTypeNone;
		StopScanningAll();
	}

	public void StopScanningAll()
	{
		WFTNP_StopScan();
		autoConnect = false;
		autoConnectPower = false;
		autoConnectCadence = false;
		autoConnectControllable = false;
		autoConnectHeart = false;
		scanDeviceType = EDeviceTypeEnum.E_DeviceTypeNone;
	}

	public void DisconnectAllSensors()
	{
		isDisconnectAllSensorsRequested = true;
		if (deviceList.Count <= 0)
		{
			return;
		}
		foreach (KeyValuePair<ulong, DirconSensor> device in deviceList)
		{
			device.Value.WFTNP_Disconnect();
		}
	}

	public void ConnectDevice(EDeviceTypeEnum deviceType, DeviceInformationStruct deviceInfo)
	{
		autoConnect = false;
		autoConnectPower = false;
		autoConnectCadence = false;
		autoConnectControllable = false;
		autoConnectHeart = false;
		StopScanningAll();
		PairDevice(deviceInfo).Await();
	}

	public async Task PairDevice(DeviceInformationStruct deviceInfo)
	{
		if (deviceInfo.hardwareProtocolType != EHardwareProtocolType.E_ProtocolNetwork)
		{
			return;
		}
		string[] array = deviceInfo.deviceUuid.Split(new string[1] { ":x:" }, StringSplitOptions.None);
		ulong num = ulong.Parse(array[0]);
		if (scanMechanism != 0)
		{
			return;
		}
		Dictionary<EDeviceTypeEnum, DirconSensor> dictionary = new Dictionary<EDeviceTypeEnum, DirconSensor>(pairedList);
		if (dictionary.ContainsKey(EDeviceTypeEnum.E_PowerSource) && dictionary.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value) && num == value.identifier)
		{
			if (deviceInfo.deviceType == EDeviceTypeEnum.E_Controllable)
			{
				value.features.controllableConnectCallback = true;
				await SendConnectCallbackManual(EDeviceTypeEnum.E_Controllable, value);
				await Task.Delay(100);
			}
			else if (deviceInfo.deviceType == EDeviceTypeEnum.E_Cadence)
			{
				value.features.cadenceConnectCallback = true;
				await SendConnectCallbackManual(EDeviceTypeEnum.E_Cadence, value);
				await Task.Delay(100);
			}
			else if (deviceInfo.deviceType == EDeviceTypeEnum.E_HeartRate)
			{
				value.features.heartConnectCallback = true;
				await SendConnectCallbackManual(EDeviceTypeEnum.E_HeartRate, value);
				await Task.Delay(100);
			}
			return;
		}
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_Cadence) && pairedList.TryGetValue(EDeviceTypeEnum.E_Cadence, out var value2) && num == value2.identifier)
		{
			if (deviceInfo.deviceType == EDeviceTypeEnum.E_HeartRate)
			{
				value2.features.heartConnectCallback = true;
				await SendConnectCallbackManual(EDeviceTypeEnum.E_HeartRate, value2);
				await Task.Delay(100);
			}
			return;
		}
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_HeartRate) && pairedList.TryGetValue(EDeviceTypeEnum.E_HeartRate, out var value3) && num == value3.identifier)
		{
			if (deviceInfo.deviceType == EDeviceTypeEnum.E_Cadence)
			{
				value3.features.cadenceConnectCallback = true;
				await SendConnectCallbackManual(EDeviceTypeEnum.E_Cadence, value3);
				await Task.Delay(100);
			}
			return;
		}
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_SecondaryPower) && pairedList.TryGetValue(EDeviceTypeEnum.E_SecondaryPower, out var value4) && num == value4.identifier)
		{
			if (deviceInfo.deviceType == EDeviceTypeEnum.E_SecondaryPower)
			{
				value4.features.secondaryPowerConnectCallback = true;
				await SendConnectCallbackManual(EDeviceTypeEnum.E_SecondaryPower, value4);
				await Task.Delay(100);
			}
			return;
		}
		string text = array[1];
		string domain = array[2];
		string type = array[3];
		string hostName = array[4];
		int port = int.Parse(array[5]);
		bool flag = SensorExists(num);
		DirconSensor sensor = ((!flag) ? new DirconSensor(this, num, domain, type, text, hostName, port) : GetSensor(num));
		sensor.sensorName = text;
		sensor.features.powerConnectCallback = true;
		sensor.features.cadenceConnectCallback = true;
		sensor.features.controllableConnectCallback = true;
		sensor.features.heartConnectCallback = true;
		sensor.features.secondaryPowerConnectCallback = true;
		if (!flag)
		{
			deviceList.Add(num, sensor);
		}
		await SendConnectCallbackManual(deviceInfo.deviceType, sensor);
		await Task.Delay(100);
		sensor.Connect();
	}

	public void DisconnectDevice(EDeviceTypeEnum deviceType, EHardwareProtocolType hardwareProtocolType)
	{
		StopScanningAll();
		if (hardwareProtocolType == EHardwareProtocolType.E_ProtocolNetwork)
		{
			UnpairDevice(deviceType).Await();
		}
	}

	private async Task UnpairDevice(EDeviceTypeEnum deviceType)
	{
		DirconSensor controllable;
		switch (deviceType)
		{
		case EDeviceTypeEnum.E_Controllable:
			if (pairedList.ContainsKey(EDeviceTypeEnum.E_Controllable))
			{
				if (pairedList.TryGetValue(EDeviceTypeEnum.E_Controllable, out controllable) && IsSensorValid(controllable))
				{
					controllable.features.controllableConnectCallback = false;
				}
				pairedList.Remove(EDeviceTypeEnum.E_Controllable);
				DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_Controllable, ESuccessOrFailEnum.E_Success);
				await Task.Delay(100);
				controllable.ResetControllableData();
			}
			break;
		case EDeviceTypeEnum.E_Cadence:
			if (pairedList.ContainsKey(EDeviceTypeEnum.E_Cadence) && pairedList.TryGetValue(EDeviceTypeEnum.E_Cadence, out controllable))
			{
				if (IsSensorValid(controllable))
				{
					controllable.features.cadenceConnectCallback = false;
				}
				pairedList.Remove(EDeviceTypeEnum.E_Cadence);
				DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_Cadence, ESuccessOrFailEnum.E_Success);
				await Task.Delay(100);
				if (scanMechanism == EScanMechanism.ScanOnly && pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && pairedList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value3) && controllable.identifier != value3.identifier && pairedList.ContainsKey(EDeviceTypeEnum.E_HeartRate) && pairedList.TryGetValue(EDeviceTypeEnum.E_HeartRate, out var value4) && controllable.identifier != value4.identifier)
				{
					controllable.Disconnect();
				}
			}
			break;
		case EDeviceTypeEnum.E_HeartRate:
			if (pairedList.ContainsKey(EDeviceTypeEnum.E_HeartRate))
			{
				if (pairedList.TryGetValue(EDeviceTypeEnum.E_HeartRate, out controllable) && IsSensorValid(controllable))
				{
					controllable.features.heartConnectCallback = false;
				}
				pairedList.Remove(EDeviceTypeEnum.E_HeartRate);
				DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_HeartRate, ESuccessOrFailEnum.E_Success);
				await Task.Delay(100);
				if (scanMechanism == EScanMechanism.ScanOnly && pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && pairedList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value) && controllable.identifier != value.identifier && pairedList.ContainsKey(EDeviceTypeEnum.E_Cadence) && pairedList.TryGetValue(EDeviceTypeEnum.E_Cadence, out var value2) && controllable.identifier != value2.identifier)
				{
					controllable.Disconnect();
				}
			}
			break;
		case EDeviceTypeEnum.E_PowerSource:
		{
			if (!pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) || !pairedList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out controllable))
			{
				break;
			}
			DirconSensor controllable2;
			if (pairedList.ContainsKey(EDeviceTypeEnum.E_Controllable))
			{
				if (pairedList.TryGetValue(EDeviceTypeEnum.E_Controllable, out controllable2) && IsSensorValid(controllable2))
				{
					controllable2.features.controllableConnectCallback = false;
				}
				pairedList.Remove(EDeviceTypeEnum.E_Controllable);
				DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_Controllable, ESuccessOrFailEnum.E_Success);
				await Task.Delay(100);
				controllable2.ResetControllableData();
				controllable2 = null;
			}
			if (pairedList.ContainsKey(EDeviceTypeEnum.E_Cadence))
			{
				if (pairedList.TryGetValue(EDeviceTypeEnum.E_Cadence, out controllable2) && IsSensorValid(controllable2))
				{
					controllable2.features.cadenceConnectCallback = false;
				}
				pairedList.Remove(EDeviceTypeEnum.E_Cadence);
				DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_Cadence, ESuccessOrFailEnum.E_Success);
				await Task.Delay(100);
				if (scanMechanism == EScanMechanism.ScanOnly && controllable2.identifier != controllable.identifier)
				{
					controllable2.Disconnect();
				}
				controllable2 = null;
			}
			if (pairedList.ContainsKey(EDeviceTypeEnum.E_HeartRate))
			{
				if (pairedList.TryGetValue(EDeviceTypeEnum.E_HeartRate, out controllable2) && IsSensorValid(controllable2))
				{
					controllable2.features.heartConnectCallback = false;
				}
				pairedList.Remove(EDeviceTypeEnum.E_HeartRate);
				DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_HeartRate, ESuccessOrFailEnum.E_Success);
				await Task.Delay(100);
				if (scanMechanism == EScanMechanism.ScanOnly && controllable2.identifier != controllable.identifier)
				{
					controllable2.Disconnect();
				}
			}
			if (IsSensorValid(controllable))
			{
				controllable.features.powerConnectCallback = false;
			}
			pairedList.Remove(EDeviceTypeEnum.E_PowerSource);
			DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_PowerSource, ESuccessOrFailEnum.E_Success);
			await Task.Delay(100);
			if (scanMechanism == EScanMechanism.ScanOnly)
			{
				controllable.Disconnect();
			}
			break;
		}
		}
	}

	public void DisconnectOnExit()
	{
		try
		{
			StopScanningAll();
			isDisconnectAllSensorsRequested = true;
			isApplicationQuitRequested = true;
			bool flag = false;
			if (deviceList.Count > 0)
			{
				foreach (KeyValuePair<ulong, DirconSensor> device in deviceList)
				{
					device.Value.WFTNP_WriteZeroGrade(device.Value.hasControlPoint ? device.Value.WFTNP_ControlPoint : device.Value.WFTNP_WriteCharacteristic);
					device.Value.QuickDisconnect();
					if (device.Value.isConnected)
					{
						flag = true;
					}
				}
			}
			pairedList.Clear();
			autoConnectDeviceList.Clear();
			WFTNP_Dispose();
			services.Clear();
			if (tickerTimer != null)
			{
				tickerTimer.Elapsed -= Ticker;
				tickerTimer.Stop();
				tickerTimer.Dispose();
				tickerTimer = null;
			}
			autoConnect = false;
			autoConnectPower = false;
			autoConnectCadence = false;
			autoConnectControllable = false;
			autoConnectHeart = false;
			isDisconnectAllSensorsRequested = false;
			isWidgetInitialized = false;
			if (flag)
			{
				Thread.Sleep(2000);
			}
			deviceList.Clear();
		}
		catch (Exception ex)
		{
			Console.WriteLine(ex.Message);
		}
	}

	public void WriteZeroGrade(EDeviceTypeEnum deviceType)
	{
		if (pairedList.ContainsKey(deviceType) && pairedList.TryGetValue(deviceType, out var value) && IsSensorValid(value) && value.features.hasControllable)
		{
			value.WFTNP_WriteZeroGrade(value.hasControlPoint ? value.WFTNP_ControlPoint : value.WFTNP_WriteCharacteristic);
		}
	}

	public void WriteGrade(float grade, float resistance)
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_Controllable) && pairedList.TryGetValue(EDeviceTypeEnum.E_Controllable, out var value) && IsSensorValid(value) && value.features.hasControllable)
		{
			value.WFTNP_WriteGrade(grade, resistance);
		}
	}

	private void Ticker(object sender, ElapsedEventArgs e)
	{
		if (!isApplicationQuitRequested)
		{
			_ = Constants.isDebugMode;
		}
	}

	public List<DeviceInformationStruct> GetAllScannedDevices()
	{
		List<DeviceInformationStruct> list = new List<DeviceInformationStruct>();
		if (isApplicationQuitRequested)
		{
			return list;
		}
		if (scanDeviceType != 0 && scanMechanism == EScanMechanism.ScanOnly)
		{
			Dictionary<EDeviceTypeEnum, DirconSensor> dictionary = new Dictionary<EDeviceTypeEnum, DirconSensor>(pairedList);
			if (dictionary.ContainsKey(EDeviceTypeEnum.E_PowerSource) && dictionary.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value))
			{
				if ((scanDeviceType == EDeviceTypeEnum.E_Controllable && value.features.hasControllable) || (scanDeviceType == EDeviceTypeEnum.E_Cadence && value.features.hasCadence))
				{
					DeviceInformationStruct deviceInformation = value.GetSensorDescription().GetDeviceInformation(scanDeviceType);
					deviceInformation.displayValue = "";
					list.Add(deviceInformation);
				}
				if (dictionary.ContainsKey(EDeviceTypeEnum.E_Cadence) && dictionary.TryGetValue(EDeviceTypeEnum.E_Cadence, out var value2) && scanDeviceType == EDeviceTypeEnum.E_Cadence && value2.features.hasHeart)
				{
					DeviceInformationStruct deviceInformation2 = value.GetSensorDescription().GetDeviceInformation(scanDeviceType);
					deviceInformation2.displayValue = "";
					list.Add(deviceInformation2);
				}
				if (dictionary.ContainsKey(EDeviceTypeEnum.E_HeartRate) && dictionary.TryGetValue(EDeviceTypeEnum.E_HeartRate, out var value3) && scanDeviceType == EDeviceTypeEnum.E_HeartRate && value3.features.hasCadence)
				{
					DeviceInformationStruct deviceInformation3 = value.GetSensorDescription().GetDeviceInformation(scanDeviceType);
					deviceInformation3.displayValue = "";
					list.Add(deviceInformation3);
				}
			}
			if (scanDeviceType == EDeviceTypeEnum.E_PowerSource || scanDeviceType == EDeviceTypeEnum.E_SecondaryPower)
			{
				Dictionary<string, string> dictionary2 = new Dictionary<string, string>(scannedList);
				if (dictionary2.Count > 0)
				{
					foreach (KeyValuePair<string, string> item2 in dictionary2)
					{
						string[] array = item2.Value.Split(new string[1] { ":x:" }, StringSplitOptions.None);
						DeviceInformationStruct item = default(DeviceInformationStruct);
						item.hardwareProtocolType = EHardwareProtocolType.E_ProtocolNetwork;
						item.deviceType = scanDeviceType;
						item.deviceName = array[1];
						item.deviceUuid = item2.Value;
						item.displayValue = "";
						item.isConnected = true;
						list.Add(item);
					}
				}
				dictionary2.Clear();
			}
		}
		return list;
	}

	public List<DeviceInformationStruct> GetConnectedDevicesList()
	{
		List<DeviceInformationStruct> list = new List<DeviceInformationStruct>();
		if (isApplicationQuitRequested)
		{
			return list;
		}
		Dictionary<EDeviceTypeEnum, DirconSensor> dictionary = new Dictionary<EDeviceTypeEnum, DirconSensor>(pairedList);
		if (dictionary.Count > 0)
		{
			foreach (KeyValuePair<EDeviceTypeEnum, DirconSensor> item in dictionary)
			{
				DirconSensor value = item.Value;
				if (IsSensorValid(value))
				{
					list.Add(value.GetSensorDescription().GetDeviceInformation(item.Key));
				}
			}
		}
		dictionary.Clear();
		return list;
	}

	public bool IsDeviceConnected(EDeviceTypeEnum deviceType)
	{
		if (pairedList.ContainsKey(deviceType) && pairedList.TryGetValue(deviceType, out var value))
		{
			return value.isConnected;
		}
		return false;
	}

	public bool IsSensorValid(DirconSensor sensor)
	{
		if (sensor != null)
		{
			return sensor.identifier != 0;
		}
		return false;
	}

	private DirconSensor GetSensor(ulong address)
	{
		if (deviceList.TryGetValue(address, out var value))
		{
			return value;
		}
		return null;
	}

	public void SetWhooshTrainerParams(WhooshTrainerMultiplierStruct multiplier)
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && pairedList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value) && IsSensorValid(value) && value.isConnected)
		{
			value.powerMultiplier = multiplier.powerMultiplier;
		}
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_Controllable) && pairedList.TryGetValue(EDeviceTypeEnum.E_Controllable, out var value2) && IsSensorValid(value2) && value2.isConnected)
		{
			value2.gradeMultiplier = multiplier.gradeMultiplier;
		}
	}

	public int GetPower()
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && pairedList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value) && IsSensorValid(value) && value.isConnected)
		{
			return value.GetPower();
		}
		return -1;
	}

	public int GetCadence()
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_Cadence) && pairedList.TryGetValue(EDeviceTypeEnum.E_Cadence, out var value) && IsSensorValid(value) && value.isConnected)
		{
			return value.GetCadence();
		}
		return -1;
	}

	public int GetHeart()
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_HeartRate) && pairedList.TryGetValue(EDeviceTypeEnum.E_HeartRate, out var value) && IsSensorValid(value) && value.isConnected)
		{
			return value.GetHeart();
		}
		return -1;
	}

	public float GetSpeed()
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_RunSpeedSensor) && pairedList.TryGetValue(EDeviceTypeEnum.E_RunSpeedSensor, out var value) && IsSensorValid(value) && value.isConnected)
		{
			return value.GetSpeed();
		}
		return -1f;
	}

	public int GetSecondaryPower()
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_SecondaryPower) && pairedList.TryGetValue(EDeviceTypeEnum.E_SecondaryPower, out var value) && IsSensorValid(value) && value.isConnected)
		{
			return value.GetPower();
		}
		return 0;
	}

	public int GetSecondaryCadence()
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_SecondaryPower) && pairedList.TryGetValue(EDeviceTypeEnum.E_SecondaryPower, out var value) && IsSensorValid(value) && value.isConnected)
		{
			return value.GetCadence();
		}
		return 0;
	}

	public SpeedSensorDataStruct GetSpeedData()
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_RunSpeedSensor) && pairedList.TryGetValue(EDeviceTypeEnum.E_RunSpeedSensor, out var value) && IsSensorValid(value))
		{
			_ = value.isConnected;
		}
		return default(SpeedSensorDataStruct);
	}

	public CalibrationData GetCalibrationData()
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && pairedList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value) && IsSensorValid(value) && value.isConnected && value.hasControlPoint && value.WFTNP_ControlPoint != null && value.fitnessMachineFeature.SpinDownControlSupported)
		{
			value.WFTNP_GetCalibrationData();
		}
		return default(CalibrationData);
	}

	public bool CheckSpinDown()
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && pairedList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value) && IsSensorValid(value))
		{
			return value.WFTNP_SupportsSpinDownCalibration();
		}
		return false;
	}

	public void RequestSpinDown()
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && pairedList.TryGetValue(EDeviceTypeEnum.E_Controllable, out var value) && IsSensorValid(value))
		{
			value.WFTNP_StartCalibration();
		}
	}

	public void SetCalibrationState(bool state)
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && pairedList.TryGetValue(EDeviceTypeEnum.E_Controllable, out var value) && IsSensorValid(value))
		{
			value.WFTNP_SetCalibrationState(state);
		}
	}

	public bool GetCalibrationState()
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && pairedList.TryGetValue(EDeviceTypeEnum.E_Controllable, out var value) && IsSensorValid(value))
		{
			value.WFTNP_GetCalibrationState();
		}
		return false;
	}

	public bool CheckERGMode()
	{
		Log("CheckERGMode");
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_Controllable) && pairedList.TryGetValue(EDeviceTypeEnum.E_Controllable, out var value) && IsSensorValid(value))
		{
			return value.WFTNP_SupportsErgometer();
		}
		return false;
	}

	public void SetERGPower(int power)
	{
		Log("SetERGPower");
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_Controllable) && pairedList.TryGetValue(EDeviceTypeEnum.E_Controllable, out var value))
		{
			Log("SetERGPower IsSensorValid(controllable) " + IsSensorValid(value));
			if (IsSensorValid(value))
			{
				value.WFTNP_SetSensorERGPower(power);
			}
		}
	}

	public void SetERGModeState(bool state)
	{
		Log("SetERGModeState");
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_Controllable) && pairedList.TryGetValue(EDeviceTypeEnum.E_Controllable, out var value) && IsSensorValid(value))
		{
			value.WFTNP_SetSensorERGModeState(state);
		}
	}

	public bool GetERGModeState()
	{
		Log("GetERGModeState");
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_Controllable) && pairedList.TryGetValue(EDeviceTypeEnum.E_Controllable, out var value) && IsSensorValid(value))
		{
			return value.WFTNP_GetSensorERGModeState();
		}
		return false;
	}

	public void Log(string msg)
	{
		Constants.isDebugMode = true;
		if (Constants.isDebugMode && DelegateCallbacks.LoggerCallback != null)
		{
			DelegateCallbacks.LoggerCallback($"WahooDirconManager::{msg} // ThreadID::{Thread.CurrentThread.ManagedThreadId}");
		}
	}

	private void CustomLog(string msg)
	{
		if (Constants.isDebugMode && DelegateCallbacks.LoggerCallback != null)
		{
			DelegateCallbacks.LoggerCallback($"NikhilDirconMan:: {Thread.CurrentThread.ManagedThreadId} // NikhilDircon::{msg}");
		}
	}

	public bool SensorExists(ulong address)
	{
		Dictionary<ulong, DirconSensor> dictionary = new Dictionary<ulong, DirconSensor>(deviceList);
		if (dictionary.Count > 0)
		{
			foreach (KeyValuePair<ulong, DirconSensor> device in deviceList)
			{
				if (device.Key == address || device.Value.identifier == address)
				{
					dictionary.Clear();
					dictionary = null;
					return true;
				}
			}
		}
		return false;
	}

	private bool GetAutoConnectCapability(EDeviceTypeEnum _deviceType, SensorDescription _desc)
	{
		switch (_deviceType)
		{
		case EDeviceTypeEnum.E_PowerSource:
			if (autoConnectPower)
			{
				return _desc.HasPower;
			}
			return false;
		case EDeviceTypeEnum.E_Cadence:
			if (autoConnectCadence)
			{
				return _desc.HasCadence;
			}
			return false;
		case EDeviceTypeEnum.E_Controllable:
			if (autoConnectControllable)
			{
				return _desc.HasControllable;
			}
			return false;
		case EDeviceTypeEnum.E_HeartRate:
			if (autoConnectHeart)
			{
				return _desc.HasHeart;
			}
			return false;
		default:
			return false;
		}
	}

	private void SetAutoConnectCapability(EDeviceTypeEnum _deviceType, bool value)
	{
		switch (_deviceType)
		{
		case EDeviceTypeEnum.E_PowerSource:
			autoConnectPower = value;
			break;
		case EDeviceTypeEnum.E_Cadence:
			autoConnectCadence = value;
			break;
		case EDeviceTypeEnum.E_Controllable:
			autoConnectControllable = value;
			break;
		case EDeviceTypeEnum.E_HeartRate:
			autoConnectHeart = value;
			break;
		case EDeviceTypeEnum.E_RunSpeedSensor:
		case EDeviceTypeEnum.E_CycleSpeedSensor:
		case EDeviceTypeEnum.E_Treadmill:
		case EDeviceTypeEnum.E_SecondaryPower:
			break;
		}
	}

	private bool GetManualConnectCapability(EDeviceTypeEnum _deviceType, DirconSensor _sensor)
	{
		CharacteristicsFeatures characteristicsFeatures = _sensor.features;
		switch (_deviceType)
		{
		case EDeviceTypeEnum.E_PowerSource:
			if (characteristicsFeatures.powerConnectCallback)
			{
				return availableSlots.PowerSource;
			}
			return false;
		case EDeviceTypeEnum.E_Cadence:
			if (characteristicsFeatures.cadenceConnectCallback)
			{
				return availableSlots.Cadence;
			}
			return false;
		case EDeviceTypeEnum.E_Controllable:
			if (characteristicsFeatures.controllableConnectCallback)
			{
				return availableSlots.Controllable;
			}
			return false;
		case EDeviceTypeEnum.E_HeartRate:
			if (characteristicsFeatures.heartConnectCallback)
			{
				return availableSlots.HeartRate;
			}
			return false;
		case EDeviceTypeEnum.E_SecondaryPower:
			if (characteristicsFeatures.secondaryPowerConnectCallback)
			{
				return availableSlots.SecondaryPower;
			}
			return false;
		default:
			return false;
		}
	}

	private void SetManualConnectCapability(EDeviceTypeEnum _deviceType, DirconSensor _sensor, bool value)
	{
		switch (_deviceType)
		{
		case EDeviceTypeEnum.E_PowerSource:
			_sensor.features.powerConnectCallback = value;
			break;
		case EDeviceTypeEnum.E_Cadence:
			_sensor.features.cadenceConnectCallback = value;
			break;
		case EDeviceTypeEnum.E_Controllable:
			_sensor.features.controllableConnectCallback = value;
			break;
		case EDeviceTypeEnum.E_HeartRate:
			_sensor.features.heartConnectCallback = value;
			break;
		case EDeviceTypeEnum.E_SecondaryPower:
			_sensor.features.secondaryPowerConnectCallback = value;
			break;
		case EDeviceTypeEnum.E_Steering:
			_sensor.features.steeringConnectCallback = value;
			break;
		case EDeviceTypeEnum.E_RunSpeedSensor:
		case EDeviceTypeEnum.E_CycleSpeedSensor:
		case EDeviceTypeEnum.E_Treadmill:
			break;
		}
	}

	public async Task SendConnectCallback(EDeviceTypeEnum _deviceType, DirconSensor _sensor)
	{
		if (autoConnect)
		{
			await SendConnectCallbackAuto(_deviceType, _sensor);
		}
		else
		{
			await SendConnectCallbackManual(_deviceType, _sensor);
		}
	}

	private async Task SendConnectCallbackManual(EDeviceTypeEnum _deviceType, DirconSensor _sensor)
	{
		if (GetManualConnectCapability(_deviceType, _sensor) && !pairedList.ContainsKey(_deviceType))
		{
			pairedList[_deviceType] = _sensor;
			DelegateCallbacks.ConnectCallback(_deviceType, ESuccessOrFailEnum.E_Success, _sensor.GetSensorDescription().GetDeviceInformation(_deviceType), EConnectionFailTypeEnum.E_FailTypeNone);
			await Task.Delay(100);
			SetManualConnectCapability(_deviceType, _sensor, value: false);
		}
	}

	private async Task SendConnectCallbackAuto(EDeviceTypeEnum _deviceType, DirconSensor _sensor)
	{
		SensorDescription sensorDescription = _sensor.GetSensorDescription();
		if (autoConnectDeviceList.ContainsKey(_deviceType) && autoConnectDeviceList.TryGetValue(_deviceType, out var _))
		{
			pairedList[_deviceType] = _sensor;
			DelegateCallbacks.ConnectCallback(_deviceType, ESuccessOrFailEnum.E_Success, sensorDescription.GetDeviceInformation(_deviceType), EConnectionFailTypeEnum.E_FailTypeNone);
			await Task.Delay(100);
			SetAutoConnectCapability(_deviceType, value: false);
		}
	}

	public void WFTNP_Init()
	{
		eventManager = (DNSSDEventManager)Activator.CreateInstance(Marshal.GetTypeFromCLSID(new Guid("BEEB932A-8D4A-4619-AEFE-A836F988B221")));
		new ComAwareEventInfo(typeof(_IDNSSDEvents_Event), "ServiceFound").AddEventHandler(eventManager, new _IDNSSDEvents_ServiceFoundEventHandler(ServiceFound));
		new ComAwareEventInfo(typeof(_IDNSSDEvents_Event), "ServiceLost").AddEventHandler(eventManager, new _IDNSSDEvents_ServiceLostEventHandler(ServiceLost));
		new ComAwareEventInfo(typeof(_IDNSSDEvents_Event), "ServiceResolved").AddEventHandler(eventManager, new _IDNSSDEvents_ServiceResolvedEventHandler(ServiceResolved));
		new ComAwareEventInfo(typeof(_IDNSSDEvents_Event), "OperationFailed").AddEventHandler(eventManager, new _IDNSSDEvents_OperationFailedEventHandler(OperationFailed));
		mainService = (DNSSDService)Activator.CreateInstance(Marshal.GetTypeFromCLSID(new Guid("24CD4DE9-FF84-4701-9DC1-9B69E0D1090A")));
		WFTNP_IsScanning = false;
	}

	public void WFTNP_StartScan()
	{
		try
		{
			if (isBonjourEnabled && !WFTNP_IsScanning)
			{
				browser = mainService.Browse((DNSSDFlags)0, 0u, "_wahoo-fitness-tnp._tcp.", null, eventManager);
				WFTNP_IsScanning = true;
			}
		}
		catch (Exception ex)
		{
			Log("Program - WFTNP_StartScan - Browser failed to start scan - Exception: " + ex.Message);
			WFTNP_StopScan();
			Thread.Sleep(1000);
			Log("Program - WFTNP_StartScan - Restart Scan after 1 second");
			WFTNP_StartScan();
		}
	}

	public void WFTNP_StopScan()
	{
		try
		{
			if (isBonjourEnabled && WFTNP_IsScanning)
			{
				if (browser != null)
				{
					browser.Stop();
				}
				WFTNP_IsScanning = false;
			}
		}
		catch (Exception ex)
		{
			Log("Program - WFTNP_StopScan - Browser failed to stop scan - Exception: " + ex.Message);
		}
	}

	public void ServiceFound(DNSSDService sref, DNSSDFlags flags, uint ifIndex, string serviceName, string regType, string domain)
	{
		Log($"Program - ServiceFound - sref: {sref.ToString()} flags: {flags} ifIndex: {ifIndex} serviceName: {serviceName} regType: {regType} domain: {domain}");
		if (regType.Equals("_wahoo-fitness-tnp._tcp."))
		{
			ResolveData resolveData = new ResolveData();
			resolveData.InterfaceIndex = ifIndex;
			resolveData.ServiceName = serviceName;
			resolveData.RegistrationType = regType;
			resolveData.Domain = domain;
			if (!services.ContainsKey(serviceName))
			{
				services.Add(serviceName, resolveData);
			}
			browser.Resolve(flags, ifIndex, serviceName, regType, domain, eventManager);
		}
	}

	public void ServiceLost(DNSSDService sref, DNSSDFlags flags, uint ifIndex, string serviceName, string regType, string domain)
	{
		Log($"Program - ServiceLost - sref: {sref.ToString()} flags: {flags} ifIndex: {ifIndex} serviceName: {serviceName} regType: {regType} domain: {domain}");
		string key = serviceName.Replace(" ", "-") + ".local.";
		if (services.ContainsKey(key))
		{
			services.Remove(key);
		}
	}

	private static string CleanResolvedName(string resolvedName)
	{
		if (string.IsNullOrEmpty(resolvedName))
		{
			return resolvedName;
		}
		if (resolvedName.EndsWith("._wahoo-fitness-tnp._tcp.local.", StringComparison.OrdinalIgnoreCase))
		{
			resolvedName = resolvedName.Substring(0, resolvedName.Length - 31);
		}
		return UnescapeDnsSdName(resolvedName);
	}

	private static string UnescapeDnsSdName(string name)
	{
		if (string.IsNullOrEmpty(name))
		{
			return name;
		}
		StringBuilder stringBuilder = new StringBuilder();
		for (int i = 0; i < name.Length; i++)
		{
			if (name[i] == '\\' && i + 3 < name.Length && char.IsDigit(name[i + 1]) && char.IsDigit(name[i + 2]) && char.IsDigit(name[i + 3]))
			{
				string s = name.Substring(i + 1, 3);
				if (int.TryParse(s, out var result) && result >= 0 && result <= 255)
				{
					stringBuilder.Append((char)result);
					i += 3;
					continue;
				}
			}
			stringBuilder.Append(name[i]);
		}
		return stringBuilder.ToString();
	}

	public void ServiceResolved(DNSSDService sref, DNSSDFlags flags, uint ifIndex, string fullName, string hostName, ushort port, TXTRecord txtRecord)
	{
		Log($"Program - ServiceResolved - hostName: {hostName} sref: {sref.ToString()} flags: {flags} ifIndex: {ifIndex} fullName: {fullName} port: {port}");
		string key = CleanResolvedName(fullName);
		if (!services.ContainsKey(key) || sensorTasks.Count > 0)
		{
			Log("Program - ServiceResolved - connection task is already running");
			return;
		}
		isConnectRequested = 0;
		ResolveData resolveData = services[key];
		resolveData.InterfaceIndex = ifIndex;
		resolveData.FullName = fullName;
		resolveData.HostName = hostName;
		resolveData.Port = port;
		resolveData.TxtRecord = txtRecord;
		string value = "";
		string text = "";
		if (resolveData.TxtRecord != null)
		{
			for (uint num = 0u; num < resolveData.TxtRecord.GetCount(); num++)
			{
				string keyAtIndex = resolveData.TxtRecord.GetKeyAtIndex(num);
				byte[] array = (byte[])(dynamic)resolveData.TxtRecord.GetValueAtIndex(num);
				string @string = Encoding.ASCII.GetString(array, 0, array.Length);
				if (keyAtIndex == "mac-address")
				{
					value = @string;
				}
				else if (keyAtIndex == "serial-number")
				{
					text = @string;
				}
			}
		}
		if (string.IsNullOrEmpty(value))
		{
			Log("Program - ServiceResolved - No mac-address found for " + fullName + ".");
			return;
		}
		if (string.IsNullOrEmpty(text))
		{
			Log("Program - ServiceResolved - No serial-number found for " + fullName + ".");
			return;
		}
		if (autoConnect && autoConnectPower && autoConnectDeviceList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && autoConnectDeviceList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value2))
		{
			string[] array2 = value2.deviceUuid.Split(new string[1] { ":x:" }, StringSplitOptions.None);
			string text2 = array2[0];
			string name = array2[1];
			string text3 = array2[2];
			string type = array2[3];
			string hostName2 = array2[4];
			int port2 = int.Parse(array2[5]);
			if (ulong.Parse(text2) == ulong.Parse(text))
			{
				DirconSensor dirconSensor = new DirconSensor(this, ulong.Parse(text), fullName, type, name, hostName2, port2);
				ulong key2 = ulong.Parse(text2.ToString().Replace(".", ""));
				if (!deviceList.ContainsKey(key2))
				{
					deviceList.Add(ulong.Parse(text2.ToString().Replace(".", "")), dirconSensor);
				}
				SendConnectCallback(value2.deviceType, dirconSensor);
				dirconSensor.Connect();
				return;
			}
		}
		if (scanMechanism == EScanMechanism.ScanOnly)
		{
			string value3 = $"{text}:x:{resolveData.ServiceName}:x:{resolveData.Domain}:x:{resolveData.RegistrationType}:x:{resolveData.HostName}:x:{resolveData.Port}";
			scannedList[hostName] = value3;
			if (pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && pairedList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value4) && !value4.isConnected && value4.IsPaired() && value4.WFTNP_HostName.Equals(hostName))
			{
				value4.TryToReconnect();
				isConnectRequested = 0;
			}
			return;
		}
		bool flag = false;
		Dictionary<ulong, DirconSensor> dictionary = new Dictionary<ulong, DirconSensor>(deviceList);
		if (dictionary.Count > 0)
		{
			foreach (KeyValuePair<ulong, DirconSensor> item in dictionary)
			{
				if (ulong.Parse(text) == item.Value.identifier)
				{
					flag = true;
					break;
				}
			}
		}
		dictionary.Clear();
		if (!flag)
		{
			DirconSensor dirconSensor2 = new DirconSensor(this, ulong.Parse(text), fullName, "_wahoo-fitness-tnp._tcp.", resolveData.ServiceName, hostName, port);
			if (!deviceList.ContainsKey(ulong.Parse(text)))
			{
				deviceList.Add(ulong.Parse(text), dirconSensor2);
			}
			dirconSensor2.Connect();
		}
		else
		{
			foreach (KeyValuePair<ulong, DirconSensor> device in deviceList)
			{
				if (ulong.Parse(text) == device.Value.identifier)
				{
					device.Value.Connect();
				}
			}
		}
		resolver.Stop();
		resolver = null;
	}

	public void OperationFailed(DNSSDService sref, DNSSDError error)
	{
		Log($"Program - OperationFailed - Operation failed error code {error}");
	}

	public void WFTNP_Dispose()
	{
		if (isBonjourEnabled)
		{
			new ComAwareEventInfo(typeof(_IDNSSDEvents_Event), "ServiceFound").RemoveEventHandler(eventManager, new _IDNSSDEvents_ServiceFoundEventHandler(ServiceFound));
			new ComAwareEventInfo(typeof(_IDNSSDEvents_Event), "ServiceLost").RemoveEventHandler(eventManager, new _IDNSSDEvents_ServiceLostEventHandler(ServiceLost));
			new ComAwareEventInfo(typeof(_IDNSSDEvents_Event), "ServiceResolved").RemoveEventHandler(eventManager, new _IDNSSDEvents_ServiceResolvedEventHandler(ServiceResolved));
			new ComAwareEventInfo(typeof(_IDNSSDEvents_Event), "OperationFailed").RemoveEventHandler(eventManager, new _IDNSSDEvents_OperationFailedEventHandler(OperationFailed));
			if (resolver != null)
			{
				resolver.Stop();
				resolver = null;
			}
			if (browser != null)
			{
				browser.Stop();
				browser = null;
			}
			if (mainService != null)
			{
				mainService.Stop();
				mainService = null;
			}
			eventManager = null;
		}
		services.Clear();
	}

	public void WFTNP_OnDeviceConnectedAtProtocol(DeviceInformationStruct deviceInfo)
	{
		if (isBonjourEnabled && autoConnect)
		{
			DeviceInformationStruct value2;
			if (autoConnectCadence && autoConnectDeviceList.ContainsKey(EDeviceTypeEnum.E_Cadence) && autoConnectDeviceList.TryGetValue(EDeviceTypeEnum.E_Cadence, out var _))
			{
				WFTNP_StartScan();
			}
			else if (autoConnectHeart && autoConnectDeviceList.ContainsKey(EDeviceTypeEnum.E_HeartRate) && autoConnectDeviceList.TryGetValue(EDeviceTypeEnum.E_HeartRate, out value2))
			{
				WFTNP_StartScan();
			}
		}
	}

	public bool GetBonjourService()
	{
		ServiceController[] array = ServiceController.GetServices();
		ServiceController[] array2 = array;
		foreach (ServiceController serviceController in array2)
		{
			if (serviceController.ServiceName == "Bonjour Service")
			{
				return true;
			}
		}
		return false;
	}

	public void InstallDirconService(string DirconnstallerPath)
	{
		ModifyFirewallConfiguration();
		InstallBonjourService(DirconnstallerPath);
	}

	public void ModifyFirewallConfiguration()
	{
		try
		{
			ProcessStartInfo processStartInfo = new ProcessStartInfo();
			processStartInfo.FileName = Environment.ExpandEnvironmentVariables("%SystemRoot%") + "\\System32\\cmd.exe";
			processStartInfo.Arguments = "/kNetsh advfirewall set allprofile state off";
			processStartInfo.WindowStyle = ProcessWindowStyle.Normal;
			processStartInfo.Verb = "runas";
			Process.Start(processStartInfo);
		}
		catch (Exception ex)
		{
			Console.WriteLine(ex.ToString());
		}
	}

	public void InstallBonjourService(string DirconnstallerPath)
	{
		DirconnstallerPath += "bonjoursdksetup.exe";
		if (File.Exists(DirconnstallerPath))
		{
			ProcessStartInfo processStartInfo = new ProcessStartInfo();
			processStartInfo.CreateNoWindow = true;
			processStartInfo.WindowStyle = ProcessWindowStyle.Maximized;
			processStartInfo.FileName = DirconnstallerPath;
			Process.Start(processStartInfo);
		}
	}
}
