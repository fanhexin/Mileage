using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices.WindowsRuntime;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Timers;
using BluetoothDevice;
using ConnectivityConstants;
using Windows.Devices.Bluetooth.Advertisement;
using Windows.Devices.Bluetooth.GenericAttributeProfile;
using Windows.Devices.Radios;
using Windows.Foundation;

namespace BluetoothManager;

public class BluetoothProgram
{
	public BluetoothLEAdvertisementWatcher advertisment;

	public EDeviceTypeEnum scanDeviceType;

	public static Dictionary<ulong, string> deviceNamesList = new Dictionary<ulong, string>();

	public Dictionary<ulong, string> scannedList;

	public Dictionary<ulong, BluetoothSensor> deviceList;

	public Dictionary<EDeviceTypeEnum, BluetoothSensor> pairedList;

	public Dictionary<EDeviceTypeEnum, DeviceInformationStruct> autoConnectDeviceList;

	public bool isScanning;

	public bool bluetoothPoweredOn;

	public bool firstScan;

	public bool autoConnect;

	public bool autoConnectPower;

	public bool autoConnectSecondaryPower;

	public bool autoConnectCadence;

	public bool autoConnectControllable;

	public bool autoConnectHeart;

	public bool isDisconnectAllSensorsRequested;

	public bool isApplicationQuitRequested;

	public bool isWidgetInitialized;

	public static bool isSteerModeAvailable;

	public ConnectivityFeatures features;

	public WhooshTrainerMultiplierStruct multiplier;

	public PairedAvailableSlots availableSlots;

	private System.Timers.Timer tickerTimer;

	private List<ulong> toBeRemoved = new List<ulong>();

	public BluetoothProgram()
	{
		scannedList = new Dictionary<ulong, string>();
		deviceList = new Dictionary<ulong, BluetoothSensor>();
		pairedList = new Dictionary<EDeviceTypeEnum, BluetoothSensor>();
		autoConnectDeviceList = new Dictionary<EDeviceTypeEnum, DeviceInformationStruct>();
		bluetoothPoweredOn = false;
		firstScan = true;
		isDisconnectAllSensorsRequested = false;
		isApplicationQuitRequested = false;
		features = default(ConnectivityFeatures);
		multiplier = default(WhooshTrainerMultiplierStruct);
		availableSlots = default(PairedAvailableSlots);
		isSteerModeAvailable = false;
		AppDomain.CurrentDomain.UnhandledException += delegate(object s, UnhandledExceptionEventArgs e)
		{
			Log($"[WindowsConnectivity] [BLE] FATAL: {e.ExceptionObject}");
		};
		TaskScheduler.UnobservedTaskException += delegate(object s, UnobservedTaskExceptionEventArgs e)
		{
			Log($"[WindowsConnectivity] [BLE] Unobserved task: {e.Exception}");
		};
	}

	public bool IsBluetoothEnabled()
	{
		Task<bool> task = CheckRadioState();
		task.Wait();
		bool result = task.Result;
		if (result)
		{
			if (!bluetoothPoweredOn)
			{
				bluetoothPoweredOn = true;
				DidUpateState(isBluetoothPoweredOn: true);
			}
		}
		else if (bluetoothPoweredOn)
		{
			bluetoothPoweredOn = false;
			DidUpateState(isBluetoothPoweredOn: false);
		}
		return result;
	}

	public async Task<bool> CheckRadioState()
	{
		Radio val = (await Radio.GetRadiosAsync()).FirstOrDefault((Radio radio) => (int)radio.Kind == 3);
		return val != null && (int)val.State == 1;
	}

	public void DidUpateState(bool isBluetoothPoweredOn)
	{
		if (isBluetoothPoweredOn)
		{
			if (!isWidgetInitialized || pairedList.Count <= 0)
			{
				return;
			}
			{
				foreach (KeyValuePair<EDeviceTypeEnum, BluetoothSensor> paired in pairedList)
				{
					BluetoothSensor value = paired.Value;
					BluetoothSensor value2;
					if (paired.Key == EDeviceTypeEnum.E_PowerSource)
					{
						value.writeCharacteristic = null;
						value.Connect();
					}
					else if (pairedList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out value2) && value.identifier != value2.identifier)
					{
						value.writeCharacteristic = null;
						value.Connect();
					}
				}
				return;
			}
		}
		if (advertisment != null)
		{
			WindowsRuntimeMarshal.RemoveEventHandler<TypedEventHandler<BluetoothLEAdvertisementWatcher, BluetoothLEAdvertisementWatcherStoppedEventArgs>>((Action<EventRegistrationToken>)advertisment.remove_Stopped, (TypedEventHandler<BluetoothLEAdvertisementWatcher, BluetoothLEAdvertisementWatcherStoppedEventArgs>)Advertisment_Stopped);
			WindowsRuntimeMarshal.RemoveEventHandler<TypedEventHandler<BluetoothLEAdvertisementWatcher, BluetoothLEAdvertisementReceivedEventArgs>>((Action<EventRegistrationToken>)advertisment.remove_Received, (TypedEventHandler<BluetoothLEAdvertisementWatcher, BluetoothLEAdvertisementReceivedEventArgs>)Advertisement_Received);
			advertisment.Stop();
		}
		scanDeviceType = EDeviceTypeEnum.E_DeviceTypeNone;
		foreach (KeyValuePair<ulong, BluetoothSensor> device in deviceList)
		{
			device.Value.ResetAllData();
			device.Value.isConnected = false;
			device.Value.writeCharacteristic = null;
			device.Value.ForceDisconnect();
		}
	}

	public void BT_UpdateFeatures(ConnectivityFeatures _features)
	{
		features = _features;
	}

	public void BT_UpdateMultiplier(WhooshTrainerMultiplierStruct _multiplier)
	{
		multiplier = _multiplier;
	}

	public void BT_UpdateSlots(PairedAvailableSlots _availableSlots)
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
			if (!string.IsNullOrEmpty(value.deviceUuid) && value.hardwareProtocolType == EHardwareProtocolType.E_ProtocolBluetooth)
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
				else if (value.deviceType == EDeviceTypeEnum.E_SecondaryPower)
				{
					autoConnectDeviceList.Add(EDeviceTypeEnum.E_SecondaryPower, value);
					autoConnectSecondaryPower = true;
				}
			}
		}
	}

	private void AutoConnectFunc(DeviceInformationStruct deviceItem)
	{
		bool flag = SensorExists(ulong.Parse(deviceItem.deviceUuid));
		BluetoothSensor bluetoothSensor = ((!flag) ? new BluetoothSensor(this, ulong.Parse(deviceItem.deviceUuid), deviceItem.deviceName) : GetSensor(ulong.Parse(deviceItem.deviceUuid)));
		bluetoothSensor.features.hasPower = deviceItem.hasPower;
		bluetoothSensor.features.hasCadence = deviceItem.hasCadence;
		bluetoothSensor.features.hasHeart = deviceItem.hasHeart;
		bluetoothSensor.features.hasSpeed = deviceItem.hasSpeed;
		bluetoothSensor.features.hasControllable = deviceItem.hasControllable;
		bluetoothSensor.sensorName = deviceItem.deviceName;
		if (!flag)
		{
			deviceList.Add(ulong.Parse(deviceItem.deviceUuid), bluetoothSensor);
		}
		bluetoothSensor.Connect();
	}

	public void OnPairWidgetOpen()
	{
		isWidgetInitialized = true;
		isDisconnectAllSensorsRequested = false;
		isApplicationQuitRequested = false;
		if (tickerTimer == null)
		{
			tickerTimer = new System.Timers.Timer(1000.0);
			tickerTimer.Elapsed += Ticker;
			tickerTimer.Start();
		}
		if (bluetoothPoweredOn && autoConnect && autoConnectPower && autoConnectDeviceList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && autoConnectDeviceList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value))
		{
			bool flag = SensorExists(ulong.Parse(value.deviceUuid));
			BluetoothSensor bluetoothSensor = ((!flag) ? new BluetoothSensor(this, ulong.Parse(value.deviceUuid), value.deviceName) : GetSensor(ulong.Parse(value.deviceUuid)));
			bluetoothSensor.features.hasPower = value.hasPower;
			bluetoothSensor.features.hasCadence = value.hasCadence;
			bluetoothSensor.features.hasHeart = value.hasHeart;
			bluetoothSensor.features.hasSpeed = value.hasSpeed;
			bluetoothSensor.features.hasControllable = value.hasControllable;
			bluetoothSensor.sensorName = value.deviceName;
			if (!flag)
			{
				deviceList.Add(ulong.Parse(value.deviceUuid), bluetoothSensor);
			}
			bluetoothSensor.Connect();
		}
	}

	public void OnPairWidgetClose()
	{
	}

	public void StartScan(EDeviceTypeEnum deviceType)
	{
		toBeRemoved.Clear();
		scanDeviceType = deviceType;
		isDisconnectAllSensorsRequested = false;
		if (autoConnect)
		{
			foreach (KeyValuePair<ulong, BluetoothSensor> device in deviceList)
			{
				foreach (KeyValuePair<EDeviceTypeEnum, DeviceInformationStruct> autoConnectDevice in autoConnectDeviceList)
				{
					if (device.Key == ulong.Parse(autoConnectDevice.Value.deviceUuid) && !pairedList.ContainsValue(device.Value))
					{
						device.Value.ForceDisconnect();
					}
				}
			}
		}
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
		int millisecondsDelay = ((!firstScan) ? 3 : 0) * 1000;
		Task.Delay(millisecondsDelay).ContinueWith(delegate
		{
			//IL_0022: Unknown result type (might be due to invalid IL or missing references)
			//IL_0027: Unknown result type (might be due to invalid IL or missing references)
			//IL_0033: Expected O, but got Unknown
			if (IsBluetoothEnabled() && !isScanning && !isDisconnectAllSensorsRequested)
			{
				BluetoothLEAdvertisementWatcher val = new BluetoothLEAdvertisementWatcher();
				val.put_ScanningMode((BluetoothLEScanningMode)1);
				advertisment = val;
				BluetoothLEAdvertisementWatcher val2 = advertisment;
				WindowsRuntimeMarshal.AddEventHandler((Func<TypedEventHandler<BluetoothLEAdvertisementWatcher, BluetoothLEAdvertisementReceivedEventArgs>, EventRegistrationToken>)val2.add_Received, (Action<EventRegistrationToken>)val2.remove_Received, (TypedEventHandler<BluetoothLEAdvertisementWatcher, BluetoothLEAdvertisementReceivedEventArgs>)Advertisement_Received);
				val2 = advertisment;
				WindowsRuntimeMarshal.AddEventHandler((Func<TypedEventHandler<BluetoothLEAdvertisementWatcher, BluetoothLEAdvertisementWatcherStoppedEventArgs>, EventRegistrationToken>)val2.add_Stopped, (Action<EventRegistrationToken>)val2.remove_Stopped, (TypedEventHandler<BluetoothLEAdvertisementWatcher, BluetoothLEAdvertisementWatcherStoppedEventArgs>)Advertisment_Stopped);
				advertisment.Start();
				isScanning = true;
			}
		});
	}

	private string GenerateTempName(string bluetoothAddress)
	{
		string text = "";
		string text2 = bluetoothAddress.Substring(0, 4);
		switch (scanDeviceType)
		{
		case EDeviceTypeEnum.E_PowerSource:
		case EDeviceTypeEnum.E_SecondaryPower:
			return "POWER-" + text2;
		case EDeviceTypeEnum.E_Controllable:
			return "CONTROL-" + text2;
		case EDeviceTypeEnum.E_Cadence:
			return "RPM-" + text2;
		case EDeviceTypeEnum.E_HeartRate:
			return "HR-" + text2;
		case EDeviceTypeEnum.E_RunSpeedSensor:
		case EDeviceTypeEnum.E_CycleSpeedSensor:
			return "SPEED-" + text2;
		case EDeviceTypeEnum.E_Treadmill:
			return "TREADMILL-" + text2;
		case EDeviceTypeEnum.E_Steering:
			return "STEER-" + text2;
		default:
			return "DEVICE-" + text2;
		}
	}

	private void Advertisement_Received(BluetoothLEAdvertisementWatcher bleWatcher, BluetoothLEAdvertisementReceivedEventArgs eventArgs)
	{
		int count = eventArgs.Advertisement.ServiceUuids.Count;
		if (!string.IsNullOrEmpty(eventArgs.Advertisement.LocalName))
		{
			deviceNamesList[eventArgs.BluetoothAddress] = eventArgs.Advertisement.LocalName;
		}
		else if (!deviceNamesList.ContainsKey(eventArgs.BluetoothAddress))
		{
			deviceNamesList[eventArgs.BluetoothAddress] = GenerateTempName(eventArgs.BluetoothAddress.ToString("X12"));
		}
		if (count <= 0)
		{
			return;
		}
		for (int i = 0; i < count; i++)
		{
			string text = eventArgs.Advertisement.ServiceUuids[i].ToString();
			if (((scanDeviceType == EDeviceTypeEnum.E_Treadmill && text.Equals(GattServiceUuids.CyclingPower.ToString())) || (scanDeviceType == EDeviceTypeEnum.E_PowerSource && text.Equals(GattServiceUuids.RunningSpeedAndCadence.ToString())) || (scanDeviceType == EDeviceTypeEnum.E_Steering && text.Equals(GattServiceUuids.CyclingPower.ToString()))) && !toBeRemoved.Contains(eventArgs.BluetoothAddress))
			{
				toBeRemoved.Add(eventArgs.BluetoothAddress);
			}
			if (((text.Equals(GattServiceUuids.CyclingPower.ToString()) || text.Equals("00001826-0000-1000-8000-00805f9b34fb")) && scanDeviceType == EDeviceTypeEnum.E_PowerSource) || ((text.Equals("ce060000-43e5-11e4-916c-0800200c9a66") || text.Equals("00001826-0000-1000-8000-00805f9b34fb")) && scanDeviceType == EDeviceTypeEnum.E_Rowing) || ((text.Equals(GattServiceUuids.CyclingPower.ToString()) || text.Equals("00001826-0000-1000-8000-00805f9b34fb")) && scanDeviceType == EDeviceTypeEnum.E_SecondaryPower) || (text.Equals(GattServiceUuids.CyclingSpeedAndCadence.ToString()) && scanDeviceType == EDeviceTypeEnum.E_Cadence) || (text.Equals(GattServiceUuids.HeartRate.ToString()) && scanDeviceType == EDeviceTypeEnum.E_HeartRate) || ((text.Equals("a026ee07-0a7d-4ab3-97fa-f1500f9feb8b") || text.Equals("00001826-0000-1000-8000-00805f9b34fb") || text.Equals("00001814-0000-1000-8000-00805f9b34fb")) && scanDeviceType == EDeviceTypeEnum.E_Treadmill) || (text.Equals("00001814-0000-1000-8000-00805f9b34fb") && scanDeviceType == EDeviceTypeEnum.E_RunSpeedSensor) || (text.Equals("00001816-0000-1000-8000-00805f9b34fb") && scanDeviceType == EDeviceTypeEnum.E_CycleSpeedSensor) || ((text.Equals("347b0001-7635-408b-8918-8ff3949ce592") || text.Equals("26d4a3ec-2e24-4364-a1bb-883addfd86bc") || text.Equals("6e400001-b5a3-f393-e0a9-e50e24dcca9e")) && scanDeviceType == EDeviceTypeEnum.E_Steering))
			{
				string text2 = deviceNamesList[eventArgs.BluetoothAddress];
				if (!Regex.IsMatch(text2, "\\d"))
				{
					text2 = text2 + "-" + eventArgs.BluetoothAddress.ToString("X12").Substring(0, 4);
				}
				if (!scannedList.ContainsKey(eventArgs.BluetoothAddress) || scannedList[eventArgs.BluetoothAddress] != text2)
				{
					scannedList[eventArgs.BluetoothAddress] = text2;
				}
			}
		}
		foreach (ulong item in toBeRemoved)
		{
			if (scannedList.ContainsKey(item))
			{
				scannedList.Remove(item);
			}
		}
	}

	private void Advertisment_Stopped(BluetoothLEAdvertisementWatcher sender, BluetoothLEAdvertisementWatcherStoppedEventArgs args)
	{
		WindowsRuntimeMarshal.RemoveEventHandler<TypedEventHandler<BluetoothLEAdvertisementWatcher, BluetoothLEAdvertisementWatcherStoppedEventArgs>>((Action<EventRegistrationToken>)advertisment.remove_Stopped, (TypedEventHandler<BluetoothLEAdvertisementWatcher, BluetoothLEAdvertisementWatcherStoppedEventArgs>)Advertisment_Stopped);
		WindowsRuntimeMarshal.RemoveEventHandler<TypedEventHandler<BluetoothLEAdvertisementWatcher, BluetoothLEAdvertisementReceivedEventArgs>>((Action<EventRegistrationToken>)advertisment.remove_Received, (TypedEventHandler<BluetoothLEAdvertisementWatcher, BluetoothLEAdvertisementReceivedEventArgs>)Advertisement_Received);
	}

	public void StopScan()
	{
		scanDeviceType = EDeviceTypeEnum.E_DeviceTypeNone;
		scannedList.Clear();
		StopScanningAll();
	}

	public void StopScanningAll()
	{
		firstScan = false;
		autoConnect = false;
		autoConnectPower = false;
		autoConnectCadence = false;
		autoConnectControllable = false;
		autoConnectHeart = false;
		if (advertisment != null)
		{
			WindowsRuntimeMarshal.RemoveEventHandler<TypedEventHandler<BluetoothLEAdvertisementWatcher, BluetoothLEAdvertisementWatcherStoppedEventArgs>>((Action<EventRegistrationToken>)advertisment.remove_Stopped, (TypedEventHandler<BluetoothLEAdvertisementWatcher, BluetoothLEAdvertisementWatcherStoppedEventArgs>)Advertisment_Stopped);
			WindowsRuntimeMarshal.RemoveEventHandler<TypedEventHandler<BluetoothLEAdvertisementWatcher, BluetoothLEAdvertisementReceivedEventArgs>>((Action<EventRegistrationToken>)advertisment.remove_Received, (TypedEventHandler<BluetoothLEAdvertisementWatcher, BluetoothLEAdvertisementReceivedEventArgs>)Advertisement_Received);
			advertisment.Stop();
		}
		scanDeviceType = EDeviceTypeEnum.E_DeviceTypeNone;
		isScanning = false;
	}

	public void DisconnectAllSensors()
	{
		isDisconnectAllSensorsRequested = true;
		if (deviceList.Count > 0)
		{
			foreach (KeyValuePair<ulong, BluetoothSensor> device in deviceList)
			{
				device.Value.DisconnectAsync().Await();
			}
		}
		if (pairedList.Count <= 0)
		{
			return;
		}
		foreach (KeyValuePair<EDeviceTypeEnum, BluetoothSensor> paired in pairedList)
		{
			paired.Value.DisconnectAsync().Await();
		}
	}

	public void ConnectDevice(DeviceInformationStruct deviceInfo)
	{
		autoConnect = false;
		autoConnectPower = false;
		autoConnectSecondaryPower = false;
		autoConnectCadence = false;
		autoConnectControllable = false;
		autoConnectHeart = false;
		StopScanningAll();
		PairDevice(deviceInfo).Await();
	}

	public async Task PairDevice(DeviceInformationStruct deviceInfo)
	{
		if (deviceInfo.hardwareProtocolType != EHardwareProtocolType.E_ProtocolBluetooth)
		{
			return;
		}
		ulong num = ulong.Parse(deviceInfo.deviceUuid);
		EDeviceTypeEnum deviceType = deviceInfo.deviceType;
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && pairedList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value) && num == value.identifier)
		{
			switch (deviceType)
			{
			case EDeviceTypeEnum.E_Controllable:
				value.features.controllableConnectCallback = true;
				await SendConnectCallback(EDeviceTypeEnum.E_Controllable, value);
				break;
			case EDeviceTypeEnum.E_Cadence:
				value.features.cadenceConnectCallback = true;
				await SendConnectCallback(EDeviceTypeEnum.E_Cadence, value);
				break;
			case EDeviceTypeEnum.E_HeartRate:
				value.features.heartConnectCallback = true;
				await SendConnectCallback(EDeviceTypeEnum.E_HeartRate, value);
				break;
			case EDeviceTypeEnum.E_Steering:
				value.features.steeringConnectCallback = true;
				await SendConnectCallback(EDeviceTypeEnum.E_Steering, value);
				break;
			}
			return;
		}
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_Cadence) && pairedList.TryGetValue(EDeviceTypeEnum.E_Cadence, out var value2) && num == value2.identifier)
		{
			if (deviceType == EDeviceTypeEnum.E_HeartRate)
			{
				value2.features.heartConnectCallback = true;
				await SendConnectCallback(EDeviceTypeEnum.E_HeartRate, value2);
			}
			return;
		}
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_HeartRate) && pairedList.TryGetValue(EDeviceTypeEnum.E_HeartRate, out var value3) && num == value3.identifier)
		{
			switch (deviceType)
			{
			case EDeviceTypeEnum.E_Cadence:
				value3.features.cadenceConnectCallback = true;
				await SendConnectCallback(EDeviceTypeEnum.E_Cadence, value3);
				break;
			case EDeviceTypeEnum.E_Treadmill:
				value3.features.treadmillConnectCallback = true;
				await SendConnectCallback(EDeviceTypeEnum.E_Treadmill, value3);
				break;
			case EDeviceTypeEnum.E_RunSpeedSensor:
				value3.features.runCadenceConnectCallback = true;
				await SendConnectCallback(EDeviceTypeEnum.E_RunSpeedSensor, value3);
				break;
			}
			return;
		}
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_RunSpeedSensor) && pairedList.TryGetValue(EDeviceTypeEnum.E_RunSpeedSensor, out var value4) && num == value4.identifier)
		{
			switch (deviceType)
			{
			case EDeviceTypeEnum.E_Treadmill:
				value4.features.treadmillConnectCallback = true;
				await SendConnectCallback(EDeviceTypeEnum.E_Treadmill, value4);
				break;
			case EDeviceTypeEnum.E_HeartRate:
				value4.features.heartConnectCallback = true;
				await SendConnectCallback(EDeviceTypeEnum.E_HeartRate, value4);
				break;
			}
			return;
		}
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_Treadmill) && pairedList.TryGetValue(EDeviceTypeEnum.E_Treadmill, out var value5) && num == value5.identifier)
		{
			switch (deviceType)
			{
			case EDeviceTypeEnum.E_RunSpeedSensor:
				value5.features.runCadenceConnectCallback = true;
				await SendConnectCallback(EDeviceTypeEnum.E_RunSpeedSensor, value5);
				break;
			case EDeviceTypeEnum.E_HeartRate:
				value5.features.heartConnectCallback = true;
				await SendConnectCallback(EDeviceTypeEnum.E_HeartRate, value5);
				break;
			}
			return;
		}
		Dictionary<ulong, string> dictionary = new Dictionary<ulong, string>(scannedList);
		if (dictionary.TryGetValue(num, out var value6))
		{
			Log($"PairDevice({num})");
			BluetoothSensor sensor = new BluetoothSensor(this, num, value6);
			deviceList[num] = sensor;
			sensor.features.powerConnectCallback = true;
			sensor.features.cadenceConnectCallback = true;
			sensor.features.controllableConnectCallback = true;
			sensor.features.heartConnectCallback = true;
			sensor.features.secondaryPowerConnectCallback = true;
			sensor.features.steeringConnectCallback = true;
			sensor.features.treadmillConnectCallback = true;
			sensor.features.runCadenceConnectCallback = true;
			sensor.features.speedSensorConnectCallback = true;
			await SendConnectCallback(deviceType, sensor);
			sensor.Connect();
		}
		scannedList.Clear();
	}

	public void DisconnectDevice(EDeviceTypeEnum deviceType, EHardwareProtocolType hardwareProtocolType)
	{
		scannedList.Clear();
		StopScanningAll();
		if (hardwareProtocolType == EHardwareProtocolType.E_ProtocolBluetooth)
		{
			UnpairDevice(deviceType).Await();
		}
	}

	private async Task UnpairDevice(EDeviceTypeEnum deviceType)
	{
		Log(string.Format("UnpairDevice - async Task {0} {1}", "UnpairDevice", deviceType));
		BluetoothSensor rower;
		BluetoothSensor cadence;
		switch (deviceType)
		{
		case EDeviceTypeEnum.E_Rowing:
			if (!pairedList.ContainsKey(EDeviceTypeEnum.E_Rowing) || !pairedList.TryGetValue(EDeviceTypeEnum.E_Rowing, out rower))
			{
				break;
			}
			if (pairedList.ContainsKey(EDeviceTypeEnum.E_Cadence) && pairedList.TryGetValue(EDeviceTypeEnum.E_Cadence, out cadence))
			{
				cadence.features.cadenceConnectCallback = false;
				pairedList.Remove(EDeviceTypeEnum.E_Cadence);
				DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_Cadence, ESuccessOrFailEnum.E_Success);
				await Task.Delay(100);
				if (pairedList.TryGetValue(EDeviceTypeEnum.E_Rowing, out var value13) && value13.identifier != cadence.identifier)
				{
					cadence.ForceDisconnect();
					cadence.SetDeviceType(EDeviceTypeEnum.E_Cadence, isConnecting: false);
				}
			}
			pairedList.Remove(EDeviceTypeEnum.E_Rowing);
			DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_Rowing, ESuccessOrFailEnum.E_Success);
			await Task.Delay(100);
			rower.features.hasStrokeRateFromRower = (rower.features.hasCadencefromCE06 = false);
			rower.ForceDisconnect();
			rower.SetDeviceType(deviceType, isConnecting: false);
			break;
		case EDeviceTypeEnum.E_Treadmill:
		{
			if (!pairedList.ContainsKey(EDeviceTypeEnum.E_Treadmill) || !pairedList.TryGetValue(EDeviceTypeEnum.E_Treadmill, out rower))
			{
				break;
			}
			if (IsSensorValid(rower))
			{
				rower.features.treadmillConnectCallback = false;
			}
			pairedList.Remove(EDeviceTypeEnum.E_Treadmill);
			DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_Treadmill, ESuccessOrFailEnum.E_Success);
			await Task.Delay(100);
			if (pairedList.ContainsKey(EDeviceTypeEnum.E_RunSpeedSensor) && pairedList.TryGetValue(EDeviceTypeEnum.E_RunSpeedSensor, out var value3))
			{
				if (value3.identifier != rower.identifier)
				{
					rower.ForceDisconnect();
					rower.SetDeviceType(deviceType, isConnecting: false);
				}
			}
			else
			{
				rower.ForceDisconnect();
				rower.SetDeviceType(deviceType, isConnecting: false);
			}
			break;
		}
		case EDeviceTypeEnum.E_RunSpeedSensor:
		{
			if (!pairedList.ContainsKey(EDeviceTypeEnum.E_RunSpeedSensor) || !pairedList.TryGetValue(EDeviceTypeEnum.E_RunSpeedSensor, out rower))
			{
				break;
			}
			if (IsSensorValid(rower))
			{
				rower.features.runCadenceConnectCallback = false;
			}
			pairedList.Remove(EDeviceTypeEnum.E_RunSpeedSensor);
			DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_RunSpeedSensor, ESuccessOrFailEnum.E_Success);
			await Task.Delay(100);
			if (pairedList.ContainsKey(EDeviceTypeEnum.E_Treadmill) && pairedList.TryGetValue(EDeviceTypeEnum.E_Treadmill, out var value5))
			{
				if (value5.identifier != rower.identifier)
				{
					rower.ForceDisconnect();
					rower.SetDeviceType(deviceType, isConnecting: false);
				}
			}
			else
			{
				rower.ForceDisconnect();
				rower.SetDeviceType(deviceType, isConnecting: false);
			}
			break;
		}
		case EDeviceTypeEnum.E_CycleSpeedSensor:
		{
			if (!pairedList.ContainsKey(EDeviceTypeEnum.E_CycleSpeedSensor) || !pairedList.TryGetValue(EDeviceTypeEnum.E_CycleSpeedSensor, out rower))
			{
				break;
			}
			if (IsSensorValid(rower))
			{
				rower.features.speedSensorConnectCallback = false;
			}
			pairedList.Remove(EDeviceTypeEnum.E_CycleSpeedSensor);
			DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_CycleSpeedSensor, ESuccessOrFailEnum.E_Success);
			await Task.Delay(100);
			if (pairedList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value12))
			{
				if (value12.identifier != rower.identifier)
				{
					rower.ForceDisconnect();
					rower.SetDeviceType(deviceType, isConnecting: false);
				}
			}
			else
			{
				rower.ForceDisconnect();
				rower.SetDeviceType(deviceType, isConnecting: false);
			}
			break;
		}
		case EDeviceTypeEnum.E_Controllable:
			if (pairedList.ContainsKey(EDeviceTypeEnum.E_Controllable) && pairedList.TryGetValue(EDeviceTypeEnum.E_Controllable, out rower))
			{
				if (IsSensorValid(rower))
				{
					rower.features.controllableConnectCallback = false;
				}
				pairedList.Remove(EDeviceTypeEnum.E_Controllable);
				DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_Controllable, ESuccessOrFailEnum.E_Success);
				await Task.Delay(100);
				rower.ResetControllableData();
				rower.SetDeviceType(deviceType, isConnecting: false);
			}
			break;
		case EDeviceTypeEnum.E_Cadence:
		{
			if (!pairedList.ContainsKey(EDeviceTypeEnum.E_Cadence) || !pairedList.TryGetValue(EDeviceTypeEnum.E_Cadence, out rower))
			{
				break;
			}
			if (IsSensorValid(rower))
			{
				rower.features.cadenceConnectCallback = false;
			}
			pairedList.Remove(EDeviceTypeEnum.E_Cadence);
			DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_Cadence, ESuccessOrFailEnum.E_Success);
			await Task.Delay(100);
			if (pairedList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value6))
			{
				if (value6.identifier == rower.identifier)
				{
					break;
				}
				if (pairedList.TryGetValue(EDeviceTypeEnum.E_HeartRate, out var value7))
				{
					if (value7.identifier != rower.identifier)
					{
						rower.ForceDisconnect();
						rower.SetDeviceType(deviceType, isConnecting: false);
					}
				}
				else
				{
					rower.ForceDisconnect();
					rower.SetDeviceType(deviceType, isConnecting: false);
				}
			}
			else
			{
				if (pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource))
				{
					break;
				}
				if (pairedList.TryGetValue(EDeviceTypeEnum.E_HeartRate, out var value8))
				{
					if (value8.identifier != rower.identifier)
					{
						rower.ForceDisconnect();
						rower.SetDeviceType(deviceType, isConnecting: false);
					}
				}
				else
				{
					rower.ForceDisconnect();
					rower.SetDeviceType(deviceType, isConnecting: false);
				}
			}
			break;
		}
		case EDeviceTypeEnum.E_HeartRate:
		{
			if (!pairedList.ContainsKey(EDeviceTypeEnum.E_HeartRate) || !pairedList.TryGetValue(EDeviceTypeEnum.E_HeartRate, out rower))
			{
				break;
			}
			if (IsSensorValid(rower))
			{
				rower.features.heartConnectCallback = false;
			}
			pairedList.Remove(EDeviceTypeEnum.E_HeartRate);
			DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_HeartRate, ESuccessOrFailEnum.E_Success);
			await Task.Delay(100);
			if (pairedList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value9))
			{
				if (value9.identifier == rower.identifier)
				{
					break;
				}
				if (pairedList.TryGetValue(EDeviceTypeEnum.E_Cadence, out var value10))
				{
					if (value10.identifier != rower.identifier)
					{
						rower.ForceDisconnect();
						rower.SetDeviceType(deviceType, isConnecting: false);
					}
				}
				else
				{
					rower.ForceDisconnect();
					rower.SetDeviceType(deviceType, isConnecting: false);
				}
			}
			else
			{
				if (pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource))
				{
					break;
				}
				if (pairedList.TryGetValue(EDeviceTypeEnum.E_Cadence, out var value11))
				{
					if (value11.identifier != rower.identifier)
					{
						rower.ForceDisconnect();
						rower.SetDeviceType(deviceType, isConnecting: false);
					}
				}
				else
				{
					rower.ForceDisconnect();
					rower.SetDeviceType(deviceType, isConnecting: false);
				}
			}
			break;
		}
		case EDeviceTypeEnum.E_SecondaryPower:
			if (pairedList.ContainsKey(EDeviceTypeEnum.E_SecondaryPower) && pairedList.TryGetValue(EDeviceTypeEnum.E_SecondaryPower, out rower) && IsSensorValid(rower))
			{
				rower.features.secondaryPowerConnectCallback = false;
				pairedList.Remove(EDeviceTypeEnum.E_SecondaryPower);
				DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_SecondaryPower, ESuccessOrFailEnum.E_Success);
				await Task.Delay(100);
				rower.ForceDisconnect();
				rower.SetDeviceType(deviceType, isConnecting: false);
			}
			break;
		case EDeviceTypeEnum.E_Steering:
		{
			Log("UnpairDevice - Unpair steering");
			if (!pairedList.ContainsKey(EDeviceTypeEnum.E_Steering) || !pairedList.TryGetValue(EDeviceTypeEnum.E_Steering, out rower))
			{
				break;
			}
			Log("UnpairDevice - steering found");
			isSteerModeAvailable = false;
			if (!IsSensorValid(rower))
			{
				break;
			}
			Log("UnpairDevice - steering valid");
			pairedList.Remove(EDeviceTypeEnum.E_Steering);
			DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_Steering, ESuccessOrFailEnum.E_Success);
			await Task.Delay(100);
			if (pairedList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value4))
			{
				if (value4.identifier != rower.identifier)
				{
					rower.ForceDisconnect();
					rower.SetDeviceType(deviceType, isConnecting: false);
					rower.features.steeringConnectCallback = false;
					rower.features.hasControllable = false;
					rower.sensorSteerModeData = null;
				}
			}
			else
			{
				rower.ForceDisconnect();
				rower.SetDeviceType(deviceType, isConnecting: false);
				rower.features.steeringConnectCallback = false;
				rower.sensorSteerModeData = null;
			}
			break;
		}
		case EDeviceTypeEnum.E_PowerSource:
		{
			if (!pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource))
			{
				break;
			}
			isSteerModeAvailable = false;
			if (pairedList.ContainsKey(EDeviceTypeEnum.E_Controllable) && pairedList.TryGetValue(EDeviceTypeEnum.E_Controllable, out rower))
			{
				rower.features.controllableConnectCallback = false;
				pairedList.Remove(EDeviceTypeEnum.E_Controllable);
				DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_Controllable, ESuccessOrFailEnum.E_Success);
				await Task.Delay(100);
				rower.ResetControllableData();
				rower.SetDeviceType(EDeviceTypeEnum.E_Controllable, isConnecting: false);
			}
			if (pairedList.ContainsKey(EDeviceTypeEnum.E_Cadence) && pairedList.TryGetValue(EDeviceTypeEnum.E_Cadence, out cadence))
			{
				cadence.features.cadenceConnectCallback = false;
				pairedList.Remove(EDeviceTypeEnum.E_Cadence);
				DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_Cadence, ESuccessOrFailEnum.E_Success);
				await Task.Delay(100);
				if (pairedList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value) && value.identifier != cadence.identifier)
				{
					cadence.ForceDisconnect();
					cadence.SetDeviceType(EDeviceTypeEnum.E_Cadence, isConnecting: false);
				}
			}
			if (pairedList.ContainsKey(EDeviceTypeEnum.E_HeartRate) && pairedList.TryGetValue(EDeviceTypeEnum.E_HeartRate, out var heart))
			{
				heart.features.heartConnectCallback = false;
				pairedList.Remove(EDeviceTypeEnum.E_HeartRate);
				DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_HeartRate, ESuccessOrFailEnum.E_Success);
				await Task.Delay(100);
				if (pairedList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value2) && value2.identifier != heart.identifier)
				{
					heart.ForceDisconnect();
					heart.SetDeviceType(EDeviceTypeEnum.E_HeartRate, isConnecting: false);
				}
			}
			if (pairedList.ContainsKey(EDeviceTypeEnum.E_SecondaryPower) && pairedList.TryGetValue(EDeviceTypeEnum.E_SecondaryPower, out var secPower))
			{
				secPower.features.secondaryPowerConnectCallback = false;
				pairedList.Remove(EDeviceTypeEnum.E_SecondaryPower);
				DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_SecondaryPower, ESuccessOrFailEnum.E_Success);
				await Task.Delay(100);
				secPower.ForceDisconnect();
				secPower.SetDeviceType(EDeviceTypeEnum.E_SecondaryPower, isConnecting: false);
			}
			if (pairedList.ContainsKey(EDeviceTypeEnum.E_Steering) && pairedList.TryGetValue(EDeviceTypeEnum.E_Steering, out var steering))
			{
				isSteerModeAvailable = false;
				steering.features.steeringConnectCallback = false;
				pairedList.Remove(EDeviceTypeEnum.E_Steering);
				DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_Steering, ESuccessOrFailEnum.E_Success);
				await Task.Delay(100);
				steering.ForceDisconnect();
				steering.SetDeviceType(EDeviceTypeEnum.E_Steering, isConnecting: false);
			}
			if (pairedList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var power))
			{
				power.features.powerConnectCallback = false;
				pairedList.Remove(EDeviceTypeEnum.E_PowerSource);
				DelegateCallbacks.DisconnectCallback(EDeviceTypeEnum.E_PowerSource, ESuccessOrFailEnum.E_Success);
				await Task.Delay(100);
				power.ForceDisconnect();
				power.SetDeviceType(deviceType, isConnecting: false);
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
				foreach (KeyValuePair<ulong, BluetoothSensor> device in deviceList)
				{
					device.Value.ForceDisconnect();
					if (device.Value.isConnected)
					{
						flag = true;
					}
				}
			}
			pairedList.Clear();
			autoConnectDeviceList.Clear();
			if (tickerTimer != null)
			{
				tickerTimer.Elapsed -= Ticker;
				tickerTimer.Stop();
				tickerTimer.Close();
				tickerTimer.Dispose();
				tickerTimer = null;
			}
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
		finally
		{
			scanDeviceType = EDeviceTypeEnum.E_DeviceTypeNone;
			autoConnect = false;
			autoConnectPower = false;
			autoConnectCadence = false;
			autoConnectControllable = false;
			autoConnectHeart = false;
			isScanning = false;
			isWidgetInitialized = false;
			firstScan = true;
			bluetoothPoweredOn = false;
			isDisconnectAllSensorsRequested = false;
			isApplicationQuitRequested = false;
		}
	}

	public void WriteZeroGrade(EDeviceTypeEnum deviceType)
	{
		if (bluetoothPoweredOn && pairedList.ContainsKey(deviceType) && pairedList.TryGetValue(deviceType, out var value) && IsSensorValid(value) && value.features.hasControllable)
		{
			value.WriteZeroGrade(value.writeCharacteristic).Await();
		}
	}

	public void WriteGrade(float grade, float resistance)
	{
		if (bluetoothPoweredOn && pairedList.ContainsKey(EDeviceTypeEnum.E_Controllable) && pairedList.TryGetValue(EDeviceTypeEnum.E_Controllable, out var value) && IsSensorValid(value))
		{
			value.WriteGrade(grade, resistance).Await();
		}
	}

	public void ResetRowingHardware()
	{
		if (bluetoothPoweredOn && pairedList.ContainsKey(EDeviceTypeEnum.E_Rowing) && pairedList.TryGetValue(EDeviceTypeEnum.E_Rowing, out var value) && IsSensorValid(value))
		{
			value.ResetPm5DisplayAsync().Await();
		}
	}

	private void Ticker(object sender, ElapsedEventArgs e)
	{
		if (!isApplicationQuitRequested && Constants.isDebugMode)
		{
			_ = features.IsDevelopment;
		}
	}

	public List<DeviceInformationStruct> GetAllScannedDevices()
	{
		List<DeviceInformationStruct> list = new List<DeviceInformationStruct>();
		if (isApplicationQuitRequested)
		{
			return list;
		}
		Dictionary<EDeviceTypeEnum, BluetoothSensor> dictionary = new Dictionary<EDeviceTypeEnum, BluetoothSensor>(pairedList);
		if (dictionary.ContainsKey(EDeviceTypeEnum.E_PowerSource) && dictionary.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value))
		{
			if ((scanDeviceType == EDeviceTypeEnum.E_Controllable && value.features.hasControllable) || (scanDeviceType == EDeviceTypeEnum.E_Cadence && value.features.hasCadence) || (scanDeviceType == EDeviceTypeEnum.E_HeartRate && value.features.hasHeart) || (scanDeviceType == EDeviceTypeEnum.E_Steering && value.sensorSteerModeData != null))
			{
				DeviceInformationStruct item = default(DeviceInformationStruct);
				item.deviceUuid = value.identifier.ToString();
				item.deviceName = value.sensorName;
				item.deviceType = scanDeviceType;
				item.displayValue = "";
				item.isConnected = true;
				list.Add(item);
			}
			if (dictionary.ContainsKey(EDeviceTypeEnum.E_SecondaryPower) && dictionary.TryGetValue(EDeviceTypeEnum.E_SecondaryPower, out var value2) && scanDeviceType == EDeviceTypeEnum.E_Controllable && value2.features.hasControllable)
			{
				DeviceInformationStruct item2 = default(DeviceInformationStruct);
				item2.deviceUuid = value2.identifier.ToString();
				item2.deviceName = value2.sensorName;
				item2.deviceType = scanDeviceType;
				item2.displayValue = "";
				item2.isConnected = true;
				list.Add(item2);
			}
			if (dictionary.ContainsKey(EDeviceTypeEnum.E_Cadence) && dictionary.TryGetValue(EDeviceTypeEnum.E_Cadence, out var value3) && value3.identifier != value.identifier && scanDeviceType == EDeviceTypeEnum.E_HeartRate && value3.features.hasHeart)
			{
				DeviceInformationStruct item3 = default(DeviceInformationStruct);
				item3.deviceUuid = value3.identifier.ToString();
				item3.deviceName = value3.sensorName;
				item3.deviceType = scanDeviceType;
				item3.displayValue = "";
				item3.isConnected = true;
				list.Add(item3);
			}
			if (dictionary.ContainsKey(EDeviceTypeEnum.E_HeartRate) && dictionary.TryGetValue(EDeviceTypeEnum.E_HeartRate, out var value4) && value4.identifier != value.identifier && scanDeviceType == EDeviceTypeEnum.E_Cadence && value4.features.hasCadence)
			{
				DeviceInformationStruct item4 = default(DeviceInformationStruct);
				item4.deviceUuid = value4.identifier.ToString();
				item4.deviceName = value4.sensorName;
				item4.deviceType = scanDeviceType;
				item4.displayValue = "";
				item4.isConnected = true;
				list.Add(item4);
			}
		}
		else
		{
			if (dictionary.ContainsKey(EDeviceTypeEnum.E_Cadence) && dictionary.TryGetValue(EDeviceTypeEnum.E_Cadence, out var value5) && scanDeviceType == EDeviceTypeEnum.E_HeartRate && value5.features.hasHeart)
			{
				DeviceInformationStruct item5 = default(DeviceInformationStruct);
				item5.deviceUuid = value5.identifier.ToString();
				item5.deviceName = value5.sensorName;
				item5.deviceType = scanDeviceType;
				item5.displayValue = "";
				item5.isConnected = true;
				list.Add(item5);
			}
			if (dictionary.ContainsKey(EDeviceTypeEnum.E_HeartRate) && dictionary.TryGetValue(EDeviceTypeEnum.E_HeartRate, out var value6) && scanDeviceType == EDeviceTypeEnum.E_Cadence && value6.features.hasCadence)
			{
				DeviceInformationStruct item6 = default(DeviceInformationStruct);
				item6.deviceUuid = value6.identifier.ToString();
				item6.deviceName = value6.sensorName;
				item6.deviceType = scanDeviceType;
				item6.displayValue = "";
				item6.isConnected = true;
				list.Add(item6);
			}
			if (dictionary.ContainsKey(EDeviceTypeEnum.E_RunSpeedSensor) && dictionary.TryGetValue(EDeviceTypeEnum.E_RunSpeedSensor, out var value7) && scanDeviceType == EDeviceTypeEnum.E_Treadmill)
			{
				DeviceInformationStruct item7 = default(DeviceInformationStruct);
				item7.deviceUuid = value7.identifier.ToString();
				item7.deviceName = value7.sensorName;
				item7.deviceType = scanDeviceType;
				item7.displayValue = "";
				item7.isConnected = true;
				list.Add(item7);
			}
			if (dictionary.ContainsKey(EDeviceTypeEnum.E_Treadmill) && dictionary.TryGetValue(EDeviceTypeEnum.E_Treadmill, out var value8) && scanDeviceType == EDeviceTypeEnum.E_RunSpeedSensor && value8.features.hasCadence)
			{
				DeviceInformationStruct item8 = default(DeviceInformationStruct);
				item8.deviceUuid = value8.identifier.ToString();
				item8.deviceName = value8.sensorName;
				item8.deviceType = scanDeviceType;
				item8.displayValue = "";
				item8.isConnected = true;
				list.Add(item8);
			}
		}
		dictionary.Clear();
		dictionary = null;
		Dictionary<ulong, string> dictionary2 = new Dictionary<ulong, string>(scannedList);
		if (dictionary2.Count > 0 && scanDeviceType != 0)
		{
			foreach (KeyValuePair<ulong, string> item10 in dictionary2)
			{
				DeviceInformationStruct item9 = default(DeviceInformationStruct);
				item9.deviceUuid = item10.Key.ToString();
				item9.deviceName = item10.Value;
				item9.deviceType = scanDeviceType;
				item9.displayValue = "";
				item9.isConnected = true;
				list.Add(item9);
			}
		}
		dictionary2.Clear();
		dictionary2 = null;
		return list;
	}

	public List<DeviceInformationStruct> GetConnectedDevicesList()
	{
		List<DeviceInformationStruct> list = new List<DeviceInformationStruct>();
		if (isApplicationQuitRequested)
		{
			return list;
		}
		Dictionary<EDeviceTypeEnum, BluetoothSensor> dictionary = new Dictionary<EDeviceTypeEnum, BluetoothSensor>(pairedList);
		if (dictionary.Count > 0)
		{
			foreach (KeyValuePair<EDeviceTypeEnum, BluetoothSensor> item in dictionary)
			{
				BluetoothSensor value = item.Value;
				if (IsSensorValid(value))
				{
					list.Add(value.GetSensorDescription().GetDeviceInformation(item.Key));
				}
			}
		}
		dictionary.Clear();
		dictionary = null;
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

	public bool IsSensorValid(BluetoothSensor sensor)
	{
		if (sensor != null)
		{
			return sensor.identifier != 0;
		}
		return false;
	}

	private BluetoothSensor GetSensor(ulong address)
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

	public int GetPower()
	{
		BluetoothSensor value2;
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && pairedList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value))
		{
			if (IsSensorValid(value) && value.isConnected)
			{
				return value.GetPower();
			}
		}
		else if (pairedList.ContainsKey(EDeviceTypeEnum.E_Treadmill) && pairedList.TryGetValue(EDeviceTypeEnum.E_Treadmill, out value2) && IsSensorValid(value2) && value2.isConnected)
		{
			return value2.GetPower();
		}
		return -1;
	}

	public int GetCadence()
	{
		BluetoothSensor value2;
		BluetoothSensor value3;
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_Cadence) && pairedList.TryGetValue(EDeviceTypeEnum.E_Cadence, out var value))
		{
			if (IsSensorValid(value) && value.isConnected)
			{
				return value.GetCadence();
			}
		}
		else if (pairedList.ContainsKey(EDeviceTypeEnum.E_RunSpeedSensor) && pairedList.TryGetValue(EDeviceTypeEnum.E_RunSpeedSensor, out value2))
		{
			if (IsSensorValid(value2) && value2.isConnected)
			{
				return value2.GetCadence();
			}
		}
		else if (pairedList.ContainsKey(EDeviceTypeEnum.E_Treadmill) && pairedList.TryGetValue(EDeviceTypeEnum.E_Treadmill, out value3) && IsSensorValid(value3) && value3.isConnected)
		{
			return value3.GetCadence();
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
		BluetoothSensor value2;
		BluetoothSensor value3;
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_Treadmill) && pairedList.TryGetValue(EDeviceTypeEnum.E_Treadmill, out var value))
		{
			if (IsSensorValid(value) && value.isConnected)
			{
				return value.GetSpeed();
			}
		}
		else if (pairedList.ContainsKey(EDeviceTypeEnum.E_RunSpeedSensor) && pairedList.TryGetValue(EDeviceTypeEnum.E_RunSpeedSensor, out value2))
		{
			if (IsSensorValid(value2) && value2.isConnected)
			{
				return value2.GetSpeed();
			}
		}
		else if (pairedList.ContainsKey(EDeviceTypeEnum.E_CycleSpeedSensor) && pairedList.TryGetValue(EDeviceTypeEnum.E_CycleSpeedSensor, out value3) && IsSensorValid(value3) && value3.isConnected)
		{
			return value3.GetSpeed();
		}
		return -1f;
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
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && pairedList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value) && IsSensorValid(value) && value.isConnected && value.writeCharacteristic != null && value.fitnessMachineFeature.SpinDownControlSupported)
		{
			return value.calibrationData;
		}
		return default(CalibrationData);
	}

	public bool CheckSpinDown()
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && pairedList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value) && IsSensorValid(value) && value.isConnected && value.writeCharacteristic != null)
		{
			string text = value.writeCharacteristic.Uuid.ToString();
			if (text.Equals("00002ad9-0000-1000-8000-00805f9b34fb"))
			{
				return value.fitnessMachineFeature.SpinDownControlSupported;
			}
		}
		return false;
	}

	public void RequestSpinDown()
	{
		if (!pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) || !pairedList.TryGetValue(EDeviceTypeEnum.E_Controllable, out var value))
		{
			return;
		}
		if (IsSensorValid(value) && value.isConnected && value.writeCharacteristic != null)
		{
			string text = value.writeCharacteristic.Uuid.ToString();
			if (text.Equals("00002ad9-0000-1000-8000-00805f9b34fb") && value.fitnessMachineFeature.SpinDownControlSupported)
			{
				value.RequestSpinDown().Await();
			}
		}
		_ = value.writeCharacteristic;
	}

	public void SetCalibrationState(bool state)
	{
		if (!pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) || !pairedList.TryGetValue(EDeviceTypeEnum.E_Controllable, out var value) || !IsSensorValid(value) || !value.isConnected || value.writeCharacteristic == null || value.bCalibrationState == state)
		{
			return;
		}
		string text = value.writeCharacteristic.Uuid.ToString();
		if (text.Equals("00002ad9-0000-1000-8000-00805f9b34fb"))
		{
			if (value.fitnessMachineFeature.SpinDownControlSupported)
			{
				value.SetCalibrationState(state);
			}
		}
		else if (text.Equals("6e40fec3-b5a3-f393-e0a9-e50e24dcca9e"))
		{
			value.SetCalibrationState(state);
		}
		else if (text.Equals("a026e005-0a7d-4ab3-97fa-f1500f9feb8b"))
		{
			value.SetCalibrationState(state);
		}
	}

	public bool GetCalibrationState()
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && pairedList.TryGetValue(EDeviceTypeEnum.E_Controllable, out var value) && IsSensorValid(value) && value.isConnected && value.writeCharacteristic != null)
		{
			string text = value.writeCharacteristic.Uuid.ToString();
			if (text.Equals("00002ad9-0000-1000-8000-00805f9b34fb") && value.fitnessMachineFeature.SpinDownControlSupported)
			{
				return value.bCalibrationState;
			}
		}
		return false;
	}

	public bool CheckERGMode()
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_Controllable) && pairedList.TryGetValue(EDeviceTypeEnum.E_Controllable, out var value) && IsSensorValid(value) && value.isConnected && value.writeCharacteristic != null)
		{
			string text = value.writeCharacteristic.Uuid.ToString();
			if (text.Equals("00002ad9-0000-1000-8000-00805f9b34fb"))
			{
				if (value.fitnessMachineFeature.PowerTargetSettingSupported)
				{
					return true;
				}
			}
			else
			{
				if (text.Equals("6e40fec3-b5a3-f393-e0a9-e50e24dcca9e"))
				{
					return true;
				}
				if (text.Equals("a026e005-0a7d-4ab3-97fa-f1500f9feb8b"))
				{
					return true;
				}
			}
		}
		return false;
	}

	public void SetERGPower(int power)
	{
		if (!pairedList.ContainsKey(EDeviceTypeEnum.E_Controllable) || !pairedList.TryGetValue(EDeviceTypeEnum.E_Controllable, out var value) || !IsSensorValid(value) || !value.isConnected || value.writeCharacteristic == null || !value.bERGModeState)
		{
			return;
		}
		string text = value.writeCharacteristic.Uuid.ToString();
		if (text.Equals("00002ad9-0000-1000-8000-00805f9b34fb"))
		{
			if (value.fitnessMachineFeature.PowerTargetSettingSupported)
			{
				value.SetERGTargetPower(power).Await();
			}
		}
		else if (text.Equals("6e40fec3-b5a3-f393-e0a9-e50e24dcca9e"))
		{
			value.SetERGTargetPower(power).Await();
		}
		else if (text.Equals("a026e005-0a7d-4ab3-97fa-f1500f9feb8b"))
		{
			value.SetERGTargetPower(power).Await();
		}
	}

	public void SetERGModeState(bool state)
	{
		if (!pairedList.ContainsKey(EDeviceTypeEnum.E_Controllable) || !pairedList.TryGetValue(EDeviceTypeEnum.E_Controllable, out var value) || !IsSensorValid(value) || !value.isConnected || value.writeCharacteristic == null || value.bERGModeState == state)
		{
			return;
		}
		string text = value.writeCharacteristic.Uuid.ToString();
		if (text.Equals("00002ad9-0000-1000-8000-00805f9b34fb"))
		{
			if (value.fitnessMachineFeature.PowerTargetSettingSupported)
			{
				value.SetERGModeState(state);
			}
		}
		else if (text.Equals("6e40fec3-b5a3-f393-e0a9-e50e24dcca9e"))
		{
			value.SetERGModeState(state);
		}
		else if (text.Equals("a026e005-0a7d-4ab3-97fa-f1500f9feb8b"))
		{
			value.SetERGModeState(state);
		}
	}

	public bool GetERGModeState()
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_Controllable) && pairedList.TryGetValue(EDeviceTypeEnum.E_Controllable, out var value) && IsSensorValid(value) && value.isConnected)
		{
			string text = value.writeCharacteristic.Uuid.ToString();
			if (text.Equals("00002ad9-0000-1000-8000-00805f9b34fb"))
			{
				if (value.fitnessMachineFeature.PowerTargetSettingSupported)
				{
					return value.bERGModeState;
				}
			}
			else
			{
				if (text.Equals("6e40fec3-b5a3-f393-e0a9-e50e24dcca9e"))
				{
					return value.bERGModeState;
				}
				if (text.Equals("a026e005-0a7d-4ab3-97fa-f1500f9feb8b"))
				{
					return value.bERGModeState;
				}
			}
		}
		return false;
	}

	public bool SensorExists(ulong address)
	{
		Dictionary<ulong, BluetoothSensor> dictionary = new Dictionary<ulong, BluetoothSensor>(deviceList);
		if (dictionary.Count > 0)
		{
			foreach (KeyValuePair<ulong, BluetoothSensor> device in deviceList)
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
		}
	}

	private bool GetManualConnectCapability(EDeviceTypeEnum _deviceType, BluetoothSensor _sensor)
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
		case EDeviceTypeEnum.E_Treadmill:
			if (characteristicsFeatures.treadmillConnectCallback)
			{
				return availableSlots.Treadmill;
			}
			return false;
		case EDeviceTypeEnum.E_RunSpeedSensor:
			if (characteristicsFeatures.runCadenceConnectCallback)
			{
				return availableSlots.RunSpeedSensor;
			}
			return false;
		case EDeviceTypeEnum.E_CycleSpeedSensor:
			if (characteristicsFeatures.speedSensorConnectCallback)
			{
				return availableSlots.CycleSpeedSensor;
			}
			return false;
		case EDeviceTypeEnum.E_Steering:
			if (characteristicsFeatures.steeringConnectCallback)
			{
				return availableSlots.Steering;
			}
			return false;
		case EDeviceTypeEnum.E_Rowing:
			return true;
		default:
			return false;
		}
	}

	private void SetManualConnectCapability(EDeviceTypeEnum _deviceType, BluetoothSensor _sensor, bool value)
	{
		CharacteristicsFeatures characteristicsFeatures = _sensor.features;
		switch (_deviceType)
		{
		case EDeviceTypeEnum.E_PowerSource:
			characteristicsFeatures.powerConnectCallback = value;
			break;
		case EDeviceTypeEnum.E_SecondaryPower:
			characteristicsFeatures.secondaryPowerConnectCallback = value;
			break;
		case EDeviceTypeEnum.E_Cadence:
			characteristicsFeatures.cadenceConnectCallback = value;
			break;
		case EDeviceTypeEnum.E_Controllable:
			characteristicsFeatures.controllableConnectCallback = value;
			break;
		case EDeviceTypeEnum.E_HeartRate:
			characteristicsFeatures.heartConnectCallback = value;
			break;
		case EDeviceTypeEnum.E_Treadmill:
			characteristicsFeatures.treadmillConnectCallback = value;
			break;
		case EDeviceTypeEnum.E_RunSpeedSensor:
			characteristicsFeatures.runCadenceConnectCallback = value;
			break;
		case EDeviceTypeEnum.E_CycleSpeedSensor:
			characteristicsFeatures.speedSensorConnectCallback = value;
			break;
		case EDeviceTypeEnum.E_Steering:
			characteristicsFeatures.steeringConnectCallback = value;
			break;
		case EDeviceTypeEnum.E_Rowing:
			break;
		}
	}

	public async Task SendConnectCallback(EDeviceTypeEnum _deviceType, BluetoothSensor _sensor)
	{
		_sensor.SetDeviceType(_deviceType, isConnecting: true);
		if (autoConnect)
		{
			await SendConnectCallbackAuto(_deviceType, _sensor);
		}
		else
		{
			await SendConnectCallbackManual(_deviceType, _sensor);
		}
	}

	private async Task SendConnectCallbackManual(EDeviceTypeEnum _deviceType, BluetoothSensor _sensor)
	{
		if (GetManualConnectCapability(_deviceType, _sensor) && !pairedList.ContainsKey(_deviceType))
		{
			pairedList[_deviceType] = _sensor;
			DelegateCallbacks.ConnectCallback(_deviceType, ESuccessOrFailEnum.E_Success, _sensor.GetSensorDescription().GetDeviceInformation(_deviceType), EConnectionFailTypeEnum.E_FailTypeNone);
			await Task.Delay(100);
			SetManualConnectCapability(_deviceType, _sensor, value: false);
		}
	}

	private async Task SendConnectCallbackAuto(EDeviceTypeEnum _deviceType, BluetoothSensor _sensor)
	{
		SensorDescription sensorDescription = _sensor.GetSensorDescription();
		if (autoConnectDeviceList.ContainsKey(_deviceType) && autoConnectDeviceList.TryGetValue(_deviceType, out var value) && GetAutoConnectCapability(_deviceType, sensorDescription) && sensorDescription.Address == value.deviceUuid)
		{
			pairedList[_deviceType] = _sensor;
			DelegateCallbacks.ConnectCallback(_deviceType, ESuccessOrFailEnum.E_Success, sensorDescription.GetDeviceInformation(_deviceType), EConnectionFailTypeEnum.E_FailTypeNone);
			await Task.Delay(100);
			SetAutoConnectCapability(_deviceType, value: false);
		}
	}

	public void Log(string msg)
	{
		if (Constants.isDebugMode && DelegateCallbacks.LoggerCallback != null)
		{
			DelegateCallbacks.LoggerCallback($"BTManager::{msg} // ThreadID::{Thread.CurrentThread.ManagedThreadId}");
		}
	}

	public void BT_OnDeviceConnectedAtProtocol(DeviceInformationStruct deviceInfo)
	{
		if (!autoConnect)
		{
			return;
		}
		DeviceInformationStruct value;
		DeviceInformationStruct value2;
		bool flag = autoConnectDeviceList.ContainsKey(EDeviceTypeEnum.E_Cadence) && autoConnectDeviceList.TryGetValue(EDeviceTypeEnum.E_Cadence, out value) && autoConnectDeviceList.ContainsKey(EDeviceTypeEnum.E_HeartRate) && autoConnectDeviceList.TryGetValue(EDeviceTypeEnum.E_HeartRate, out value2) && value.deviceUuid == value2.deviceUuid;
		if (autoConnectCadence && autoConnectDeviceList.ContainsKey(EDeviceTypeEnum.E_Cadence) && autoConnectDeviceList.TryGetValue(EDeviceTypeEnum.E_Cadence, out var value3) && !pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource))
		{
			ulong address = ulong.Parse(value3.deviceUuid);
			BluetoothSensor bluetoothSensor = ((!SensorExists(address)) ? new BluetoothSensor(this, ulong.Parse(value3.deviceUuid), value3.deviceName) : GetSensor(address));
			bluetoothSensor.sensorName = value3.deviceName;
			if (!SensorExists(address))
			{
				deviceList.Add(ulong.Parse(value3.deviceUuid), bluetoothSensor);
			}
			bluetoothSensor.Connect();
		}
		if (autoConnectHeart && autoConnectDeviceList.ContainsKey(EDeviceTypeEnum.E_HeartRate) && autoConnectDeviceList.TryGetValue(EDeviceTypeEnum.E_HeartRate, out var value4) && !flag && !pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource))
		{
			ulong address2 = ulong.Parse(value4.deviceUuid);
			BluetoothSensor bluetoothSensor2 = ((!SensorExists(address2)) ? new BluetoothSensor(this, ulong.Parse(value4.deviceUuid), value4.deviceName) : GetSensor(address2));
			bluetoothSensor2.sensorName = value4.deviceName;
			if (!SensorExists(address2))
			{
				deviceList.Add(ulong.Parse(value4.deviceUuid), bluetoothSensor2);
			}
			bluetoothSensor2.Connect();
		}
	}

	public void BT_CheckControlViaAnt()
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && pairedList.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var value) && IsSensorValid(value) && value.isConnected && value.wahooCharacteristic != null)
		{
			value.AskWahooForAnt().Await();
		}
	}

	public async void BT_ListAllBTDevices()
	{
	}

	public async void BT_DisconnectById(string id)
	{
	}

	public void SetMillSpeed(float speed)
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_Treadmill) && pairedList.TryGetValue(EDeviceTypeEnum.E_Treadmill, out var value) && IsSensorValid(value) && value.isConnected && value.wahooCharacteristic != null)
		{
			value.SetTreadmillSpeed(speed).Await();
		}
	}

	public void StepTreadmillSpeed(bool IsStepUp, bool IsHighStep)
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_Treadmill) && pairedList.TryGetValue(EDeviceTypeEnum.E_Treadmill, out var value) && IsSensorValid(value) && value.isConnected && value.wahooCharacteristic != null)
		{
			value.MillSpeedStep(IsStepUp, IsHighStep).Await();
		}
	}

	public void SetMillGrade(float grade)
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_Treadmill) && pairedList.TryGetValue(EDeviceTypeEnum.E_Treadmill, out var value) && IsSensorValid(value) && value.isConnected && value.wahooCharacteristic != null)
		{
			value.SetTreadmillGrade(grade).Await();
		}
	}

	public void StepTreadmillGrade(bool IsStepUp, bool IsHighStep)
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_Treadmill) && pairedList.TryGetValue(EDeviceTypeEnum.E_Treadmill, out var value) && IsSensorValid(value) && value.isConnected && value.wahooCharacteristic != null)
		{
			value.MillGradeStep(IsStepUp, IsHighStep).Await();
		}
	}

	public void StepMillLateral(bool IsRightGrade)
	{
		if (pairedList.ContainsKey(EDeviceTypeEnum.E_Treadmill) && pairedList.TryGetValue(EDeviceTypeEnum.E_Treadmill, out var value) && IsSensorValid(value) && value.isConnected)
		{
			_ = value.wahooCharacteristic;
		}
	}
}
