using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices.WindowsRuntime;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using Abstracts;
using BluetoothManager;
using BluetoothUtility;
using ConnectivityConstants;
using FunctionsManager;
using SteerMode;
using Windows.Devices.Bluetooth;
using Windows.Devices.Bluetooth.GenericAttributeProfile;
using Windows.Foundation;
using Windows.Storage.Streams;

namespace BluetoothDevice;

public class BluetoothSensor : SensorBase
{
	public BluetoothLEDevice bluetoothDevice;

	public GattCharacteristic writeCharacteristic;

	public GattCharacteristic conceptWriteCharacteristic;

	public GattCharacteristic wahooCharacteristic;

	public List<GattDeviceService> servicesList = new List<GattDeviceService>();

	public List<GattCharacteristic> readables = new List<GattCharacteristic>();

	public List<GattCharacteristic> notifications = new List<GattCharacteristic>();

	public RowerData newRowerData;

	public int RowingResetCounter;

	private DateTime? _sessionStartTime;

	private DateTime? _strokeStartTime;

	private TimeSpan _currentElapsed = TimeSpan.Zero;

	private TimeSpan _rowingTimer = TimeSpan.Zero;

	private int oldDistance;

	private Dictionary<EDeviceTypeEnum, bool> sensorDevices = new Dictionary<EDeviceTypeEnum, bool>();

	private static List<byte> slipBuffer = new List<byte>();

	private static bool didSlipFrameSkipped;

	private static ushort sensorAntId;

	private bool isNotifying;

	private bool isNotified;

	private bool isConnectionStatusChangedSubscribed;

	public SteerModeData sensorSteerModeData;

	public BC2Data sensorBC2data;

	public BluetoothSensor(BluetoothProgram parent_, ulong identifier_, string deviceName_)
		: base(parent_, identifier_, deviceName_)
	{
		writeCharacteristic = null;
		isNotifying = false;
		isNotified = false;
		SetPeripheralNameOnInit();
	}

	public void Connect()
	{
		isDisconnectRequested = false;
		if (!isConnected && !isNotified && !isNotifying)
		{
			isNotifying = true;
			CreateBluetoothDeviceAsync().Await();
		}
	}

	private async Task CreateBluetoothDeviceAsync()
	{
		try
		{
			bluetoothDevice = await BluetoothLEDevice.FromBluetoothAddressAsync(identifier);
			if (bluetoothDevice != null)
			{
				DidCreateBluetoothDevice();
			}
			else
			{
				DidFailToCreateBluetoothDevice();
			}
		}
		catch (Exception)
		{
			isNotifying = false;
		}
	}

	private void DidCreateBluetoothDevice()
	{
		DiscoverServices();
	}

	private void DidFailToCreateBluetoothDevice()
	{
		ResetLocalData();
		isConnected = false;
		isNotifying = false;
		if (!IsPaired() && !GetParent<BluetoothProgram>().autoConnect)
		{
			ForceDisconnect();
		}
		else if (GetParent<BluetoothProgram>().IsBluetoothEnabled() && (IsPaired() || GetParent<BluetoothProgram>().autoConnect))
		{
			Task.Delay(5000).ContinueWith(delegate
			{
				Connect();
			});
		}
		else
		{
			ForceDisconnect();
		}
	}

	private void DiscoverServices()
	{
		DiscoverServicesAsync().Await();
	}

	private async Task DiscoverServicesAsync()
	{
		_ = 1;
		try
		{
			GattDeviceServicesResult val = await bluetoothDevice.GetGattServicesAsync((BluetoothCacheMode)1);
			if (val != null)
			{
				if ((int)val.Status == 0)
				{
					await DidDiscoverServicesAsync(val);
				}
				else
				{
					DidFailToDiscoverServicesAsync();
				}
			}
		}
		catch (Exception)
		{
		}
	}

	private void DidFailToDiscoverServicesAsync()
	{
		if (!IsPaired() && !GetParent<BluetoothProgram>().autoConnect)
		{
			ForceDisconnect();
		}
		else if (GetParent<BluetoothProgram>().IsBluetoothEnabled() && (IsPaired() || GetParent<BluetoothProgram>().autoConnect))
		{
			Task.Delay(3000).ContinueWith(delegate
			{
				if (bluetoothDevice != null)
				{
					DiscoverServices();
				}
				else
				{
					Connect();
				}
			});
		}
		else
		{
			ForceDisconnect();
		}
	}

	private async Task DidDiscoverServicesAsync(GattDeviceServicesResult services)
	{
		ResetLocalData();
		if (!isConnected)
		{
			if (GetParent<BluetoothProgram>().autoConnect)
			{
				await GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_PowerSource, this);
			}
			isConnected = true;
			BluetoothLEDevice val = bluetoothDevice;
			WindowsRuntimeMarshal.AddEventHandler((Func<TypedEventHandler<BluetoothLEDevice, object>, EventRegistrationToken>)val.add_ConnectionStatusChanged, (Action<EventRegistrationToken>)val.remove_ConnectionStatusChanged, (TypedEventHandler<BluetoothLEDevice, object>)Device_ConnectionStatusChanged);
			isConnectionStatusChangedSubscribed = true;
			SetPeripheralNameOnConnect();
		}
		isDisconnectUnexpected = false;
		for (int i = 0; i < services.Services.Count; i++)
		{
			GattDeviceService service = services.Services[i];
			if (service.Uuid.ToString().Equals("00001818-0000-1000-8000-00805f9b34fb"))
			{
				features.hasPowerFrom2A63 = true;
				SetDevicePreference();
				await GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_PowerSource, this);
				await Task.Delay(100);
			}
			if (service.Uuid.ToString().Equals("ce060000-43e5-11e4-916c-0800200c9a66"))
			{
				await GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_Rowing, this);
				await Task.Delay(100);
			}
		}
		for (int i = 0; i < services.Services.Count; i++)
		{
			GattDeviceService service = services.Services[i];
			BluetoothLEAttributeDisplay bluetoothLEAttributeDisplay = new BluetoothLEAttributeDisplay(service);
			servicesList.Add(bluetoothLEAttributeDisplay.service);
			GattCharacteristicsResult characteristics = null;
			try
			{
				characteristics = await bluetoothLEAttributeDisplay.service.GetCharacteristicsAsync((BluetoothCacheMode)1);
			}
			catch (Exception)
			{
			}
			if (characteristics == null)
			{
				continue;
			}
			for (int j = 0; j < characteristics.Characteristics.Count; j++)
			{
				BluetoothLEAttributeDisplay characteristicAttribute = new BluetoothLEAttributeDisplay(characteristics.Characteristics[j]);
				string characteristicUUID = characteristicAttribute.characteristic.Uuid.ToString();
				if ((characteristicUUID.Equals("00002acc-0000-1000-8000-00805f9b34fb") || characteristicUUID.Equals("00002a65-0000-1000-8000-00805f9b34fb") || characteristicUUID.Equals("00002a5c-0000-1000-8000-00805f9b34fb") || characteristicUUID.Equals("00002a54-0000-1000-8000-00805f9b34fb") || characteristicUUID.Equals("00002ad4-0000-1000-8000-00805f9b34fb") || characteristicUUID.Equals("00002ad5-0000-1000-8000-00805f9b34fb") || characteristicUUID.Equals("00002ad6-0000-1000-8000-00805f9b34fb") || characteristicUUID.Equals("00002ad7-0000-1000-8000-00805f9b34fb") || characteristicUUID.Equals("00002ad8-0000-1000-8000-00805f9b34fb") || characteristicUUID.Equals("00002a29-0000-1000-8000-00805f9b34fb") || characteristicUUID.Equals("00002a24-0000-1000-8000-00805f9b34fb") || characteristicUUID.Equals("00002a25-0000-1000-8000-00805f9b34fb") || characteristicUUID.Equals("a026e03d-0a7d-4ab3-97fa-f1500f9feb8b")) && CanRead(characteristicAttribute.characteristic) && !readables.Contains(characteristicAttribute.characteristic))
				{
					readables.Add(characteristicAttribute.characteristic);
				}
				if (characteristicUUID.Equals("6e40fec3-b5a3-f393-e0a9-e50e24dcca9e") || characteristicUUID.Equals("a026e005-0a7d-4ab3-97fa-f1500f9feb8b") || characteristicUUID.Equals("00002ad9-0000-1000-8000-00805f9b34fb") || characteristicUUID.Equals("ce060034-43e5-11e4-916c-0800200c9a66") || characteristicUUID.Equals("ce060021-43e5-11e4-916c-0800200c9a66") || characteristicUUID.Equals("6e400002-b5a3-f393-e0a9-e50e24dcca9e"))
				{
					features.hasControllable = true;
					if (characteristicUUID.Equals("00002ad9-0000-1000-8000-00805f9b34fb"))
					{
						writeCharacteristic = characteristicAttribute.characteristic;
					}
					else if (writeCharacteristic == null)
					{
						if (characteristicUUID.Equals("6e40fec3-b5a3-f393-e0a9-e50e24dcca9e"))
						{
							writeCharacteristic = characteristicAttribute.characteristic;
						}
						else if (writeCharacteristic == null)
						{
							writeCharacteristic = characteristicAttribute.characteristic;
						}
					}
					if (characteristicUUID.Equals("6e400002-b5a3-f393-e0a9-e50e24dcca9e"))
					{
						writeCharacteristic = characteristicAttribute.characteristic;
					}
					if (features.hasPowerFrom2A63)
					{
						await GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_Controllable, this);
						await Task.Delay(100);
					}
					if (characteristicUUID.Equals("ce060034-43e5-11e4-916c-0800200c9a66"))
					{
						DataWriter val2 = new DataWriter();
						val2.WriteByte((byte)3);
						await characteristicAttribute.characteristic.WriteValueAsync(val2.DetachBuffer());
					}
					else if (characteristicUUID.Equals("ce060021-43e5-11e4-916c-0800200c9a66"))
					{
						conceptWriteCharacteristic = characteristicAttribute.characteristic;
						await ResetPm5DisplayAsync();
					}
				}
				if (characteristicUUID.Equals("a026e03e-0a7d-4ab3-97fa-f1500f9feb8b"))
				{
					Log("wahoo control char found and subscribed");
					wahooCharacteristic = characteristicAttribute.characteristic;
					notifications.Add(characteristicAttribute.characteristic);
				}
				if (characteristicUUID.Equals("a026e03d-0a7d-4ab3-97fa-f1500f9feb8b") || characteristicUUID.Equals("a026e040-0a7d-4ab3-97fa-f1500f9feb8b"))
				{
					notifications.Add(characteristicAttribute.characteristic);
				}
				if (characteristicUUID.Equals("a026e037-0a7d-4ab3-97fa-f1500f9feb8b"))
				{
					wahooCharacteristic = characteristicAttribute.characteristic;
					notifications.Add(characteristicAttribute.characteristic);
				}
				if (!characteristicUUID.Equals("6e40fec3-b5a3-f393-e0a9-e50e24dcca9e") && !characteristicUUID.Equals("6E40FEC2-B5A3-F393-E0A9-E50E24DCCA9E") && !characteristicUUID.Equals("a026e005-0a7d-4ab3-97fa-f1500f9feb8b") && !characteristicUUID.Equals("00002ad9-0000-1000-8000-00805f9b34fb") && !characteristicUUID.Equals("00002ada-0000-1000-8000-00805f9b34fb") && !characteristicUUID.Equals("00002ad2-0000-1000-8000-00805f9b34fb") && !characteristicUUID.Equals("00002a63-0000-1000-8000-00805f9b34fb") && !characteristicUUID.Equals("00002a5b-0000-1000-8000-00805f9b34fb") && !characteristicUUID.Equals("00002a37-0000-1000-8000-00805f9b34fb") && !characteristicUUID.Equals("a026e03c-0a7d-4ab3-97fa-f1500f9feb8b") && !characteristicUUID.Equals("26d42a4d-2e24-4364-a1bb-883addfd86bc") && !characteristicUUID.Equals("347b0030-7635-408b-8918-8ff3949ce592") && !characteristicUUID.Equals("347b0032-7635-408b-8918-8ff3949ce592") && !characteristicUUID.Equals("00002acd-0000-1000-8000-00805f9b34fb") && !characteristicUUID.Equals("00002a53-0000-1000-8000-00805f9b34fb") && !characteristicUUID.Equals("ce060080-43e5-11e4-916c-0800200c9a66") && !characteristicUUID.Equals("00002ad1-0000-1000-8000-00805f9b34fb") && !characteristicUUID.Equals("ce060022-43e5-11e4-916c-0800200c9a66") && !characteristicUUID.Equals("6e400003-b5a3-f393-e0a9-e50e24dcca9e") && !characteristicUUID.Equals("2701000a-489a-4a48-9da8-80097e460d77"))
				{
					continue;
				}
				Log("DDCA - Added notification/indication to notifications array - Name: " + sensorName + " | Service: " + service.Uuid.ToString().Substring(4, 4) + " | Characteristic: " + characteristicAttribute.characteristic.Uuid.ToString());
				if ((!CanNotify(characteristicAttribute.characteristic) && !CanIndicate(characteristicAttribute.characteristic)) || notifications.Contains(characteristicAttribute.characteristic))
				{
					continue;
				}
				bool flag = false;
				if (characteristicUUID.Equals("a026e03c-0a7d-4ab3-97fa-f1500f9feb8b") || characteristicUUID.Equals("26d42a4d-2e24-4364-a1bb-883addfd86bc") || characteristicUUID.Equals("347b0030-7635-408b-8918-8ff3949ce592"))
				{
					CreateSteerData();
				}
				if (characteristicUUID.Equals("6e400003-b5a3-f393-e0a9-e50e24dcca9e"))
				{
					sensorBC2data = default(BC2Data);
					sensorBC2data.Initialize();
					flag = true;
				}
				if (flag && sensorSteerModeData == null)
				{
					if (!(sensorDevices.TryGetValue(EDeviceTypeEnum.E_Steering, out var value) && value))
					{
						continue;
					}
					if (!features.steeringConnectCallback)
					{
						features.steeringConnectCallback = true;
						GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_Steering, this).Await();
					}
					CreateSteerData();
				}
				notifications.Add(characteristicAttribute.characteristic);
				subscriptions.Add(characteristicAttribute.characteristic.Uuid.ToString(), 0);
			}
		}
		if (readables.Count > 0)
		{
			for (int i = 0; i < readables.Count; i++)
			{
				GattCharacteristic characteristic = readables[i];
				try
				{
					await ReadValueAsync(characteristic);
				}
				catch (Exception)
				{
				}
			}
		}
		if (sensorDevices.TryGetValue(EDeviceTypeEnum.E_Rowing, out var value2) && value2)
		{
			bool flag2 = notifications.Any((GattCharacteristic c) => c.Uuid.ToString().Equals("00002ad1-0000-1000-8000-00805f9b34fb"));
			bool flag3 = notifications.Any((GattCharacteristic c) => c.Uuid.ToString().Equals("ce060080-43e5-11e4-916c-0800200c9a66"));
			if (flag3 && flag2)
			{
				notifications.Remove(notifications.First((GattCharacteristic c) => c.Uuid.ToString().Equals("00002ad1-0000-1000-8000-00805f9b34fb")));
				subscriptions.Remove("00002ad1-0000-1000-8000-00805f9b34fb");
			}
		}
		if (notifications.Count > 0)
		{
			for (int i = 0; i < notifications.Count; i++)
			{
				GattCharacteristic characteristic2 = notifications[i];
				GattClientCharacteristicConfigurationDescriptorValue flag4 = (GattClientCharacteristicConfigurationDescriptorValue)(CanNotify(characteristic2) ? 1 : 2);
				try
				{
					if (await SetNotifyAsync(characteristic2, flag4))
					{
						GattCharacteristic val3 = characteristic2;
						WindowsRuntimeMarshal.AddEventHandler((Func<TypedEventHandler<GattCharacteristic, GattValueChangedEventArgs>, EventRegistrationToken>)val3.add_ValueChanged, (Action<EventRegistrationToken>)val3.remove_ValueChanged, (TypedEventHandler<GattCharacteristic, GattValueChangedEventArgs>)DidUpdateValueForCharacteristic);
						Subscribe(characteristic2);
					}
				}
				catch (Exception)
				{
				}
			}
		}
		if (features.hasControllable && writeCharacteristic != null)
		{
			if (writeCharacteristic.Uuid.ToString().Equals("00002ad9-0000-1000-8000-00805f9b34fb"))
			{
				try
				{
					if (await WriteBytes(writeCharacteristic, new byte[1]))
					{
						try
						{
							await WriteBytes(writeCharacteristic, new byte[7] { 17, 0, 0, 0, 0, 0, 0 });
						}
						catch (Exception)
						{
						}
						try
						{
							await WriteBytes(writeCharacteristic, new byte[1] { 7 });
						}
						catch (Exception)
						{
						}
					}
				}
				catch (Exception)
				{
				}
			}
			else if (writeCharacteristic.Uuid.ToString().Equals("a026e005-0a7d-4ab3-97fa-f1500f9feb8b"))
			{
				if (!(await WriteGrade(0f, 0f)))
				{
				}
			}
			else if (writeCharacteristic.Uuid.ToString().Equals("6e40fec3-b5a3-f393-e0a9-e50e24dcca9e"))
			{
				await WriteGrade(0f, 0f);
			}
		}
		await AskWahooForAnt();
		isNotifying = false;
	}

	private void DidUpdateValueForCharacteristic(GattCharacteristic sender, GattValueChangedEventArgs args)
	{
		isNotified = true;
		if (isDisconnectRequested)
		{
			DisconnectAsync().Await();
			return;
		}
		string text = sender.Uuid.ToString();
		string text2 = BluetoothLEAttributeDisplay.Utilities.FormatValue(args.CharacteristicValue, DataFormat.Hex);
		if (string.IsNullOrEmpty(text2))
		{
			return;
		}
		if (text.Equals("a026e037-0a7d-4ab3-97fa-f1500f9feb8b"))
		{
			ReadWahooANTLink(text2);
		}
		else if (text.Equals("a026e03c-0a7d-4ab3-97fa-f1500f9feb8b"))
		{
			ReadSteeringData(text2);
		}
		else if (text.Equals("347b0030-7635-408b-8918-8ff3949ce592") && text2.Length >= 4)
		{
			ReadSterzoSteering(text2);
		}
		else if (text.Equals("26d42a4d-2e24-4364-a1bb-883addfd86bc") && text2.Length >= 4)
		{
			ReadJetBlackSteering(text2);
		}
		else
		{
			if (text.Equals("347b0032-7635-408b-8918-8ff3949ce592") && text2.Length >= 4)
			{
				return;
			}
			if (text == "00002a63-0000-1000-8000-00805f9b34fb" && text2.Length >= 4)
			{
				ReadCyclingPowerMeasurement(text2);
				return;
			}
			if (text == "00002a5b-0000-1000-8000-00805f9b34fb" && text2.Length >= 2)
			{
				ReadCSCMeasurement(text2);
				return;
			}
			switch (text)
			{
			case "00002a37-0000-1000-8000-00805f9b34fb":
				ReadHRMeasurement(text2);
				return;
			case "00002ad2-0000-1000-8000-00805f9b34fb":
				if (text2.Length >= 4)
				{
					ReadFTMSBikeData(text2);
					return;
				}
				break;
			case "6E40FEC2-B5A3-F393-E0A9-E50E24DCCA9E":
				return;
			}
			if (text.Equals("00002ada-0000-1000-8000-00805f9b34fb"))
			{
				ReadFTMSStatus(text2);
			}
			else if (text.Equals("00002ad9-0000-1000-8000-00805f9b34fb"))
			{
				ReadFTMSControlPoint(sender, text2);
			}
			else if (text.Equals("00002acd-0000-1000-8000-00805f9b34fb"))
			{
				ReadTreadmillData(text2);
			}
			else if (text.Equals("00002a53-0000-1000-8000-00805f9b34fb"))
			{
				ReadRSCMeasurement(text2);
			}
			else if (text.Equals("ce060080-43e5-11e4-916c-0800200c9a66"))
			{
				ReadMultiplexData(text2);
			}
			else if (text.Equals("00002ad1-0000-1000-8000-00805f9b34fb"))
			{
				ReadGenericRower(text2);
			}
			else if (text.Equals("6e400003-b5a3-f393-e0a9-e50e24dcca9e"))
			{
				ReadCycplusBC2(text2);
			}
			else if (text.Equals("2701000a-489a-4a48-9da8-80097e460d77"))
			{
				if (sensorAntId == 0)
				{
					sensorAntId = ExtractFavAntId(sensorName);
				}
				ReadFaveroTx(text2);
			}
		}
	}

	private void ReadFaveroTx(string hexValue)
	{
		hexValue = hexValue.Replace(" ", "").Replace("-", "").Replace("{", "")
			.Replace("}", "");
		if (hexValue.Length % 2 != 0)
		{
			hexValue = "0" + hexValue;
		}
		byte[] array = new byte[hexValue.Length / 2];
		for (int i = 0; i < array.Length; i++)
		{
			array[i] = Convert.ToByte(hexValue.Substring(i * 2, 2), 16);
		}
		byte[] array2 = array;
		foreach (byte b in array2)
		{
			SlipFeedByte(b);
		}
	}

	private void ReadCycplusBC2(string hexValue)
	{
		if (!sensorDevices.TryGetValue(EDeviceTypeEnum.E_Steering, out var _))
		{
			return;
		}
		if (!features.steeringConnectCallback)
		{
			features.steeringConnectCallback = true;
			GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_Steering, this).Await();
			Task.Delay(100).Await();
		}
		if (hexValue.Length >= 24)
		{
			string text = hexValue.Substring(0, 7);
			string text2 = hexValue.Substring(10, 2);
			string text3 = hexValue.Substring(12, 12);
			string text4 = text3.Substring(0, 2);
			string text5 = text3.Substring(2, 2);
			string hex = text3.Substring(4, 2);
			string hex2 = text3.Substring(6, 2);
			int num = (int)Functions.GetDecimalFromHex(hex);
			int num2 = (int)Functions.GetDecimalFromHex(hex2);
			sensorBC2data.isLongPress = false;
			if (num != sensorBC2data.lastPlusCount)
			{
				sensorBC2data.isLongPress = text4 == "04" || text4 == "05";
				sensorBC2data.buttonData = ((text4 == "01" || text4 == "04") ? SteerDirectionStatus.DIR_RIGHT_BEGIN : SteerDirectionStatus.DIR_RIGHT_END);
			}
			else if (num2 != sensorBC2data.lastMinusCount)
			{
				sensorBC2data.isLongPress = text5 == "04" || text5 == "05";
				sensorBC2data.buttonData = ((text5 == "01" || text5 == "04") ? SteerDirectionStatus.DIR_LEFT_BEGIN : SteerDirectionStatus.DIR_LEFT_END);
			}
			sensorBC2data.lastPlusCount = num;
			sensorBC2data.lastMinusCount = num2;
			DelegateCallbacks.BC2Delegete(sensorBC2data);
			Log($"ReadBC2 (6E4X3) - Name: {sensorName} | Button: {sensorBC2data.buttonData} | LongPress?: {sensorBC2data.isLongPress} | hex: {hexValue}");
		}
	}

	private void ReadWahooANTLink(string hexValue)
	{
		if (hexValue.Length == 12)
		{
			DelegateCallbacks.WahooANTCallback(hexValue.Substring(hexValue.Length - 4));
		}
	}

	private void ReadSteeringData(string hexValue)
	{
		if (!features.steeringConnectCallback)
		{
			features.steeringConnectCallback = true;
			GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_Steering, this).Await();
			Task.Delay(100).Await();
		}
		if (sensorSteerModeData != null)
		{
			sensorSteerModeData.UpdateSensorSteerModeValues(hexValue);
		}
		else
		{
			CreateSteerData();
		}
	}

	private void ReadSterzoSteering(string hexValue)
	{
		if (!features.steeringConnectCallback)
		{
			features.steeringConnectCallback = true;
			GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_Steering, this).Await();
			Task.Delay(100).Await();
		}
		if (sensorSteerModeData != null)
		{
			sensorSteerModeData.UpdateSteerAngleRizer(hexValue);
		}
		else
		{
			CreateSteerData();
		}
	}

	private void ReadJetBlackSteering(string hexValue)
	{
		if (!features.steeringConnectCallback)
		{
			features.steeringConnectCallback = true;
			GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_Steering, this).Await();
			Task.Delay(100).Await();
		}
		if (sensorSteerModeData != null)
		{
			sensorSteerModeData.UpdateSteerAngleValues(hexValue);
		}
		else
		{
			CreateSteerData();
		}
	}

	private void ReadCyclingPowerMeasurement(string hexValue)
	{
		if (!sensorDevices.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var _) && !sensorDevices.TryGetValue(EDeviceTypeEnum.E_SecondaryPower, out var _))
		{
			return;
		}
		if (!features.IsPowerMeasurementFlagRead)
		{
			features.IsPowerMeasurementFlagRead = true;
			string hex = hexValue.Substring(0, 4);
			string text = Functions.ReverseString(Functions.GetBinaryFromHex(hex, 16));
			if (text.Substring(5, 1) == "1")
			{
				features.hasCadenceFrom2A63 = true;
				SetDevicePreference();
				GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_Cadence, this).Await();
				Task.Delay(100).Await();
			}
		}
		if (features.getPowerFrom2A63)
		{
			hexUtilities.CalculatePowerFrom2A63(hexValue, sensorName);
			Power = hexUtilities.powerFrom2A63;
			if (GetParent<BluetoothProgram>().pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && GetParent<BluetoothProgram>().pairedList[EDeviceTypeEnum.E_PowerSource].identifier == identifier)
			{
				PowerInstantCallback();
			}
			if (features.hasSpeedFrom2A5B)
			{
				features.hasSpeedFrom2A5B = false;
				GetParent<BluetoothProgram>().DisconnectDevice(EDeviceTypeEnum.E_CycleSpeedSensor, EHardwareProtocolType.E_ProtocolBluetooth);
			}
		}
		if (features.getCadenceFrom2A63)
		{
			hexUtilities.CalculateCadenceFrom2A63(hexValue, sensorName);
			Cadence = hexUtilities.cadenceFrom2A63;
		}
		Log($"ReadCP (2A63) - Name: {sensorName} | CPower: {Power} | Cadence: {Cadence} | hex: {hexValue}");
	}

	private void ReadCSCMeasurement(string hexValue)
	{
		if (!features.IsCSCMeasurementFlagRead)
		{
			features.IsCSCMeasurementFlagRead = true;
			string hex = hexValue.Substring(0, 2);
			string text = Functions.ReverseString(Functions.GetBinaryFromHex(hex, 16));
			if (text.Substring(0, 1) == "1" && !features.hasPower)
			{
				features.hasSpeedFrom2A5B = true;
				SetDevicePreference();
				GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_CycleSpeedSensor, this).Await();
				Task.Delay(100).Await();
			}
			if (text.Substring(1, 1) == "1")
			{
				features.hasCadenceFrom2A5B = true;
				SetDevicePreference();
				GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_Cadence, this).Await();
				Task.Delay(100).Await();
			}
		}
		if (features.getCadenceFrom2A5B)
		{
			hexUtilities.CalculateCadenceFrom2A5B(hexValue, sensorName);
			Cadence = hexUtilities.cadenceFrom2A5B;
		}
		if (features.getSpeedFrom2A5B)
		{
			hexUtilities.CalculateSpeedFrom2A5B(hexValue, sensorName);
			Speed = hexUtilities.speedFrom2A5B;
			SpeedInstantCallback();
		}
		Log($"ReadCSCMeasurement (2A5B) - Name: {sensorName} | hexValue:{hexValue} | Cadence: {Cadence} | Speed: {Speed}");
	}

	private void ReadHRMeasurement(string hexValue)
	{
		if (!features.IsHeartRateMeasurementFlagRead)
		{
			features.IsHeartRateMeasurementFlagRead = true;
			features.hasHeartFrom2A37 = true;
			SetDevicePreference();
			GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_HeartRate, this).Await();
			Task.Delay(100).Await();
		}
		hexUtilities.CalculateHeartFrom2A37(hexValue, sensorName);
		Heart = hexUtilities.heartRateFrom2A37;
	}

	private void ReadFTMSBikeData(string hexValue)
	{
		if (!sensorDevices.TryGetValue(EDeviceTypeEnum.E_PowerSource, out var _) && !sensorDevices.TryGetValue(EDeviceTypeEnum.E_SecondaryPower, out var _))
		{
			return;
		}
		if (!features.IsIndoorBikeDataFlagRead)
		{
			features.IsIndoorBikeDataFlagRead = true;
			string hex = hexValue.Substring(0, 4);
			string text = Functions.ReverseString(Functions.GetBinaryFromHex(hex, 32));
			if (text.Substring(0, 1) == "1")
			{
				features.hasSpeedFrom2AD2 = true;
				SetDevicePreference();
			}
			if (text.Substring(2, 1) == "1")
			{
				features.hasCadenceFrom2AD2 = true;
				SetDevicePreference();
				GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_Cadence, this).Await();
				Task.Delay(100).Await();
			}
			if (text.Substring(6, 1) == "1")
			{
				features.hasPowerFrom2AD2 = true;
				SetDevicePreference();
				GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_PowerSource, this).Await();
				Task.Delay(100).Await();
			}
			if (!features.hasPowerFrom2A63 && features.hasControllable)
			{
				GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_Controllable, this).Await();
				Task.Delay(100).Await();
			}
		}
		if (features.getCadenceFrom2AD2)
		{
			hexUtilities.CalculateCadenceFrom2AD2(hexValue, sensorName);
			Cadence = hexUtilities.cadenceFrom2AD2;
		}
		if (features.getPowerFrom2AD2)
		{
			hexUtilities.CalculatePowerFrom2AD2(hexValue, sensorName);
			Power = hexUtilities.powerFrom2AD2;
			if (GetParent<BluetoothProgram>().pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && GetParent<BluetoothProgram>().pairedList[EDeviceTypeEnum.E_PowerSource].identifier == identifier)
			{
				PowerInstantCallback();
			}
		}
		if (features.getSpeedFrom2AD2)
		{
			hexUtilities.CalculateSpeedFrom2AD2(hexValue, sensorName);
			Speed = hexUtilities.speedFrom2AD2;
			SpeedInstantCallback();
		}
		if (bCalibrationState)
		{
			hexUtilities.CalculateSpeedFrom2AD2(hexValue, sensorName);
			calibrationData.speed = hexUtilities.speedFrom2AD2;
		}
	}

	private void SpeedInstantCallback()
	{
		MyWhoosh.ConnectedDevicesData.speed = Speed;
		DelegateCallbacks.ConnectivityCallBack(MyWhoosh.ConnectedDevicesData);
	}

	private void PowerInstantCallback()
	{
		MyWhoosh.ConnectedDevicesData.power = (int)Power;
		DelegateCallbacks.ConnectivityCallBack(MyWhoosh.ConnectedDevicesData);
	}

	private void ReadFTMSStatus(string hexValue)
	{
		if (!hexValue.Substring(0, 2).Equals("14"))
		{
			return;
		}
		int num = int.Parse(hexValue.Substring(2, 2));
		if (num != 1 || calibrationData.status != ECalibrationStatus.E_KeepPedaling)
		{
			calibrationData.SetStatus(num);
			switch (num)
			{
			case 1:
				bCalibrationState = true;
				break;
			case 2:
			case 3:
				Task.Delay(5000);
				bCalibrationState = false;
				break;
			}
		}
	}

	private void ReadFTMSControlPoint(GattCharacteristic sender, string hexValue)
	{
		if (hexValue.Length >= 6)
		{
			if (hexValue.Substring(0, 2) == "80" && hexValue.Substring(2, 2) == "00" && hexValue.Substring(4, 2) == "01")
			{
				bHandShakedFTMS = true;
				WriteZeroGrade(sender).Wait();
			}
			else if (hexValue.Substring(0, 2) == "80" && hexValue.Substring(2, 2) == "13" && hexValue.Substring(4, 2) == "01")
			{
				bCalibrationState = true;
				calibrationData.SetStatus(5);
				calibrationData.lowTargetSpeed = (int)((double)Functions.GetDecimalFromHex(hexValue.Substring(6, 4)) * 0.01);
				calibrationData.highTargetSpeed = (int)((double)Functions.GetDecimalFromHex(hexValue.Substring(10, 4)) * 0.01);
			}
			else if (hexValue.Substring(0, 2) == "80" && hexValue.Substring(2, 2) == "13" && hexValue.Substring(4, 2) == "04")
			{
				bCalibrationState = false;
				calibrationData.SetStatus(3);
			}
			else if (hexValue.Substring(0, 2) == "80" && hexValue.Substring(2, 2) == "11")
			{
				_ = hexValue.Substring(4, 2) == "04";
			}
		}
	}

	private void ReadTreadmillData(string hexValue)
	{
		if (!features.IsTreadmillFlagRead)
		{
			features.IsTreadmillFlagRead = true;
			features.treadmillConnectCallback = true;
			features.hasSpeed = true;
			GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_Treadmill, this).Await();
			Task.Delay(100).Await();
		}
		string hex = hexValue.Substring(0, 4);
		string text = Functions.ReverseString(Functions.GetBinaryFromHex(hex, 32));
		if (text[0] != '1')
		{
			string text2 = hexValue.Substring(4, 4);
			Speed = (float)Functions.GetDecimalFromHex(text2) / 100f;
			Cadence = -1L;
			Log($"ReadTRD - TRDML Name: {sensorName} | Speed: {Speed} km/h | Speed: {(float)Functions.GetDecimalFromHex(text2) / 100f} | Cadence: {Cadence} spm | hexSpeed: {text2}");
			SpeedInstantCallback();
		}
	}

	private void ReadRSCMeasurement(string hexValue)
	{
		if (features.hasHeartFrom2A37 && GetParent<BluetoothProgram>().pairedList.ContainsKey(EDeviceTypeEnum.E_RunSpeedSensor) && GetParent<BluetoothProgram>().pairedList[EDeviceTypeEnum.E_RunSpeedSensor].identifier != identifier)
		{
			features.IsRSCFlagRead = (features.hasCadence = (features.hasSpeed = false));
			return;
		}
		if (!features.IsRSCFlagRead)
		{
			features.IsRSCFlagRead = true;
			features.hasCadence = true;
			features.runCadenceConnectCallback = true;
			GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_RunSpeedSensor, this).Await();
			Task.Delay(100).Await();
			features.hasSpeed = true;
			features.treadmillConnectCallback = true;
			GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_Treadmill, this).Await();
			Task.Delay(100).Await();
		}
		string text = hexValue.Substring(0, 2);
		string text2 = hexValue.Substring(2, 4);
		string hex = hexValue.Substring(6, 2);
		if (hexValue.Length >= 20)
		{
			string text3 = hexValue.Substring(8, 4);
			string text4 = hexValue.Substring(12);
		}
		Speed = (float)Functions.GetDecimalFromHex(text2) / 256f * 3.6f;
		Cadence = Functions.GetDecimalFromHex(hex) * 2;
		Log($"ReadRSC - SHOES Name: {sensorName} | Speed: {Speed:F2} km/h | Speed: {(float)Functions.GetDecimalFromHex(text2) / 256f * 3.6f} | Cadence: {Cadence} spm | hexSpeed: {text2}");
		SpeedInstantCallback();
	}

	private void UpdateRowingStates(byte[] payload)
	{
		if (payload != null && payload.Length >= 19)
		{
			uint num = (uint)(payload[3] | (payload[4] << 8) | (payload[5] << 16));
			uint num2 = (uint)((float)num * 0.1f);
			if (num2 != newRowerData.strokeDistance)
			{
				newRowerData.strokeDistance = num2;
				MyWhoosh.ConnectedDevicesData.strokeTime = (int)newRowerData.strokeDistance;
			}
			newRowerData.rowingState = payload[9];
			newRowerData.strokeState = payload[10];
		}
	}

	private void UpdateInstantMetrics(byte[] payload)
	{
		newRowerData.spm = payload[5];
		Cadence = newRowerData.spm;
		ushort num = BitConverter.ToUInt16(payload, 7);
		newRowerData.pace = (double)(int)num / 100.0;
	}

	private void UpdateDriveMetrics(byte[] payload)
	{
		newRowerData.driveLen = (int)payload[6];
		newRowerData.driveTime = (double)(int)payload[7] / 100.0;
	}

	private void UpdatePowerMetrics(byte[] payload)
	{
		if (payload.Length >= 15)
		{
			newRowerData.powerRaw = BitConverter.ToUInt16(payload, 3);
			Power = newRowerData.powerRaw;
		}
	}

	public async Task<bool> ResetPm5DisplayAsync()
	{
		if (!isConnected)
		{
			return false;
		}
		ResetRowingSession();
		if (conceptWriteCharacteristic != null)
		{
			byte[] bufferData = new byte[9] { 241, 118, 4, 19, 2, 1, 2, 96, 242 };
			byte[] justRideNew = new byte[12]
			{
				241, 118, 7, 1, 1, 1, 19, 2, 1, 1,
				97, 242
			};
			try
			{
				await WriteBytes(conceptWriteCharacteristic, bufferData);
				await Task.Delay(150);
				await WriteBytes(conceptWriteCharacteristic, justRideNew);
			}
			catch (Exception)
			{
				return false;
			}
		}
		return false;
	}

	private void SendRowingCallbacks()
	{
		if (newRowerData.rowingState == 0)
		{
			MyWhoosh.ConnectedDevicesData.strokeState = StrokeStateEnum.INACTIVE;
			MyWhoosh.ConnectedDevicesData.rowingState = RowingStateEnum.INACTIVE;
			MyWhoosh.ConnectedDevicesData.strokeLength = 0;
			MyWhoosh.ConnectedDevicesData.power = 0;
			MyWhoosh.ConnectedDevicesData.cadence = 0;
			Power = 0L;
			Cadence = 0L;
			DelegateCallbacks.ConnectivityCallBack(MyWhoosh.ConnectedDevicesData);
		}
		else
		{
			MyWhoosh.ConnectedDevicesData.cadence = newRowerData.spm;
			MyWhoosh.ConnectedDevicesData.power = newRowerData.powerRaw;
			MyWhoosh.ConnectedDevicesData.speed = (float)newRowerData.pace;
			MyWhoosh.ConnectedDevicesData.strokeLength = (int)newRowerData.driveLen;
			MyWhoosh.ConnectedDevicesData.strokeTime = newRowerData.strokeDistance;
			MyWhoosh.ConnectedDevicesData.strokeState = (StrokeStateEnum)newRowerData.strokeState;
			MyWhoosh.ConnectedDevicesData.rowingState = (RowingStateEnum)newRowerData.rowingState;
			Power = MyWhoosh.ConnectedDevicesData.power;
			Cadence = (MyWhoosh.ConnectedDevicesData.cadence = newRowerData.spm);
			DelegateCallbacks.ConnectivityCallBack(MyWhoosh.ConnectedDevicesData);
		}
	}

	private void ReadGenericRower(string hexValue)
	{
		if (!sensorDevices.TryGetValue(EDeviceTypeEnum.E_Rowing, out var value) || !value)
		{
			return;
		}
		string hex = hexValue.Substring(0, 4);
		string text = Functions.ReverseString(Functions.GetBinaryFromHex(hex, 16));
		int num = 0;
		int num2 = 0;
		int num3 = 0;
		int num4 = 0;
		int num5 = 0;
		if (text[0] == '1')
		{
			return;
		}
		string hex2 = hexValue.Substring(4, 2);
		string hex3 = hexValue.Substring(6, 4);
		int num6 = (int)Functions.GetDecimalFromHex(hex2);
		int num7 = (int)Functions.GetDecimalFromHex(hex3);
		if (!features.hasStrokeRateFromRower)
		{
			features.hasStrokeRateFromRower = true;
			GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_Rowing, this).Await();
			newRowerData.Initialize();
		}
		if (text[2] == '1')
		{
			string hex4 = hexValue.Substring(10, 6);
			num = (int)Functions.GetDecimalFromHex(hex4);
		}
		if (text[3] == '1')
		{
			string hex5 = hexValue.Substring(16, 4);
			num2 = (int)Functions.GetDecimalFromHex(hex5);
			if (!features.hasCadencefromCE06)
			{
				features.hasCadencefromCE06 = true;
				GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_Cadence, this).Await();
			}
		}
		if (text[5] == '1')
		{
			string hex6 = hexValue.Substring(20, 4);
			num3 = (int)Functions.GetDecimalFromHex(hex6);
		}
		if (text[6] == '1')
		{
			string hex7 = hexValue.Substring(24, 4);
			num4 = (int)Functions.GetDecimalFromHex(hex7);
		}
		if (text[10] == '1')
		{
			string hex8 = hexValue.Substring(28, 2);
			num5 = (int)Functions.GetDecimalFromHex(hex8);
		}
		if (num5 > 0)
		{
			_rowingTimer = DateTime.UtcNow - _strokeStartTime.Value;
		}
		else
		{
			_strokeStartTime = DateTime.UtcNow;
			_rowingTimer = TimeSpan.Zero;
		}
		if (num7 != newRowerData.strokeCount)
		{
			MyWhoosh.ConnectedDevicesData.strokeState = StrokeStateEnum.DRIVING;
			MyWhoosh.ConnectedDevicesData.rowingState = RowingStateEnum.ACTIVE;
			MyWhoosh.ConnectedDevicesData.strokeLength = 40;
		}
		else
		{
			MyWhoosh.ConnectedDevicesData.strokeState = StrokeStateEnum.INACTIVE;
			MyWhoosh.ConnectedDevicesData.rowingState = RowingStateEnum.INACTIVE;
			MyWhoosh.ConnectedDevicesData.strokeLength = 0;
		}
		newRowerData.strokeCount = num7;
		MyWhoosh.ConnectedDevicesData.power = num3;
		MyWhoosh.ConnectedDevicesData.speed = num2;
		MyWhoosh.ConnectedDevicesData.strokeTime = num;
		MyWhoosh.ConnectedDevicesData.cadence = num6 / 2;
		DelegateCallbacks.ConnectivityCallBack(MyWhoosh.ConnectedDevicesData);
		Power = num3;
		Speed = ((num2 == 0) ? 0f : (500f / (float)num2 * 3.6f));
		Cadence = num6 / 2;
		Log($"RGR // sR {num6 / 2} sC {num7} totDist {num} oldDist {oldDistance}  met {num5} Time {_currentElapsed.TotalSeconds:F0} rowTime {_rowingTimer.TotalMilliseconds:F3}");
	}

	private void ReadMultiplexData(string hexValue)
	{
		if (!sensorDevices.TryGetValue(EDeviceTypeEnum.E_Rowing, out var value) || !value)
		{
			return;
		}
		if (!features.hasStrokeRateFromRower)
		{
			newRowerData.Initialize();
			GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_Rowing, this).Await();
			features.hasStrokeRateFromRower = true;
		}
		string text = hexValue.Replace("-", "").Replace(" ", "");
		byte[] array = new byte[text.Length / 2];
		for (int i = 0; i < array.Length; i++)
		{
			array[i] = Convert.ToByte(text.Substring(i * 2, 2), 16);
		}
		byte b = array[0];
		byte[] payload = array.Skip(1).ToArray();
		switch (b)
		{
		case 49:
			UpdateRowingStates(payload);
			break;
		case 50:
			if (!features.hasCadencefromCE06)
			{
				features.hasCadencefromCE06 = true;
				GetParent<BluetoothProgram>().SendConnectCallback(EDeviceTypeEnum.E_Cadence, this).Await();
			}
			UpdateInstantMetrics(payload);
			break;
		case 53:
			UpdateDriveMetrics(payload);
			break;
		case 54:
			UpdatePowerMetrics(payload);
			break;
		}
		SendRowingCallbacks();
	}

	public async Task<bool> ReadValueAsync(GattCharacteristic characteristic)
	{
		GattReadResult val = await characteristic.ReadValueAsync((BluetoothCacheMode)1);
		if ((int)val.Status == 0)
		{
			string text = BluetoothLEAttributeDisplay.Utilities.FormatValue(val.Value, DataFormat.Hex);
			ReadAllSupportedFeatures(characteristic, text);
			Log("RVA - Name: " + sensorName + " | Characteristic: " + characteristic.Uuid.ToString().Substring(4, 4) + " is read successfully. hexValue " + text);
			return true;
		}
		return false;
	}

	public async Task<bool> SetNotifyAsync(GattCharacteristic characteristic, GattClientCharacteristicConfigurationDescriptorValue flag)
	{
		//IL_0016: Unknown result type (might be due to invalid IL or missing references)
		//IL_0017: Unknown result type (might be due to invalid IL or missing references)
		if ((int)(await characteristic.WriteClientCharacteristicConfigurationDescriptorAsync(flag)) == 0)
		{
			return true;
		}
		return false;
	}

	public async Task DisableNotificationsAsync()
	{
		isNotifying = true;
		if (notifications.Count > 0)
		{
			for (int i = 0; i < notifications.Count; i++)
			{
				GattCharacteristic characteristic = notifications[i];
				if (characteristic != null && IsSubscribed(characteristic))
				{
					WindowsRuntimeMarshal.RemoveEventHandler<TypedEventHandler<GattCharacteristic, GattValueChangedEventArgs>>((Action<EventRegistrationToken>)characteristic.remove_ValueChanged, (TypedEventHandler<GattCharacteristic, GattValueChangedEventArgs>)DidUpdateValueForCharacteristic);
					await SetNotifyAsync(characteristic, (GattClientCharacteristicConfigurationDescriptorValue)0);
					Unsubscribe(characteristic);
				}
			}
			notifications.Clear();
			subscriptions.Clear();
		}
		if (readables.Count > 0)
		{
			for (int j = 0; j < readables.Count; j++)
			{
				_ = readables[j];
			}
			readables.Clear();
		}
		if (writeCharacteristic != null)
		{
			writeCharacteristic = null;
		}
		if (servicesList.Count > 0)
		{
			for (int k = 0; k < servicesList.Count; k++)
			{
				GattDeviceService val = servicesList[k];
				if (val == null)
				{
					continue;
				}
				try
				{
					val.Session.Dispose();
					val.Dispose();
				}
				catch (Exception)
				{
				}
				finally
				{
				}
			}
			servicesList.Clear();
		}
		isNotifying = false;
		isNotified = false;
	}

	public void ForceDisableNotifications()
	{
		if (notifications.Count > 0)
		{
			for (int i = 0; i < notifications.Count; i++)
			{
				GattCharacteristic val = notifications[i];
				if (val != null)
				{
					if (IsSubscribed(val))
					{
						WindowsRuntimeMarshal.RemoveEventHandler<TypedEventHandler<GattCharacteristic, GattValueChangedEventArgs>>((Action<EventRegistrationToken>)val.remove_ValueChanged, (TypedEventHandler<GattCharacteristic, GattValueChangedEventArgs>)DidUpdateValueForCharacteristic);
						Unsubscribe(val);
					}
					val = null;
				}
			}
			notifications.Clear();
			subscriptions.Clear();
		}
		if (readables.Count > 0)
		{
			for (int j = 0; j < readables.Count; j++)
			{
				GattCharacteristic val2 = readables[j];
				val2 = null;
			}
			readables.Clear();
		}
		if (writeCharacteristic != null)
		{
			writeCharacteristic = null;
		}
		if (wahooCharacteristic != null)
		{
			wahooCharacteristic = null;
		}
		if (servicesList.Count > 0)
		{
			for (int k = 0; k < servicesList.Count; k++)
			{
				GattDeviceService val3 = servicesList[k];
				if (val3 == null)
				{
					continue;
				}
				try
				{
					val3.Session.Dispose();
					val3.Dispose();
				}
				catch (Exception)
				{
				}
				finally
				{
					val3 = null;
				}
			}
			servicesList.Clear();
		}
		isNotifying = false;
		isNotified = false;
	}

	public async Task DisconnectAsync()
	{
		if (IsPaired() || !isConnected || !isNotified || isNotifying)
		{
			return;
		}
		isDisconnectRequested = true;
		writeCharacteristic = null;
		BluetoothLEDevice device = Interlocked.Exchange(ref bluetoothDevice, null);
		if (device == null)
		{
			ForceDisableNotifications();
			return;
		}
		try
		{
			await DisableNotificationsAsync();
			await Task.Delay(100);
			device.Dispose();
		}
		catch (Exception arg)
		{
			Log($"DisconnectAsync failed: {arg}");
		}
		finally
		{
			isConnected = false;
			isNotified = false;
			isNotifying = false;
		}
	}

	public void ForceDisconnect()
	{
		Log("ForceDisconnect() // Name: " + sensorName);
		if (!isDisconnectRequested)
		{
			isDisconnectRequested = true;
			ForceDisableNotifications();
			Dispose();
		}
	}

	public void Dispose()
	{
		if (isConnectionStatusChangedSubscribed)
		{
			if (bluetoothDevice != null)
			{
				WindowsRuntimeMarshal.RemoveEventHandler<TypedEventHandler<BluetoothLEDevice, object>>((Action<EventRegistrationToken>)bluetoothDevice.remove_ConnectionStatusChanged, (TypedEventHandler<BluetoothLEDevice, object>)Device_ConnectionStatusChanged);
			}
			isConnectionStatusChangedSubscribed = false;
		}
		if (bluetoothDevice != null)
		{
			if (isConnectionStatusChangedSubscribed)
			{
				isConnectionStatusChangedSubscribed = false;
			}
			bluetoothDevice.Dispose();
			bluetoothDevice = null;
			GC.Collect();
		}
		sensorDevices.Clear();
		sensorBC2data.Initialize();
		isConnected = false;
		isNotifying = false;
		isNotified = false;
		features.powerConnectCallback = false;
		features.cadenceConnectCallback = false;
		features.controllableConnectCallback = false;
		features.heartConnectCallback = false;
		features.steeringConnectCallback = false;
		features.IsPowerMeasurementFlagRead = false;
		features.IsCSCMeasurementFlagRead = false;
		features.IsHeartRateMeasurementFlagRead = false;
		features.IsIndoorBikeDataFlagRead = false;
		features.IsTreadmillFlagRead = false;
		features.IsRSCFlagRead = false;
		isDisconnectRequested = false;
		isDisconnectUnexpected = false;
		sensorAntId = 0;
	}

	private void Device_ConnectionStatusChanged(BluetoothLEDevice sender, object args)
	{
		//IL_0001: Unknown result type (might be due to invalid IL or missing references)
		if ((int)sender.ConnectionStatus != 0)
		{
			return;
		}
		isConnected = false;
		isNotifying = false;
		isNotified = false;
		bHandShakedFTMS = false;
		writeCharacteristic = null;
		ResetAllData();
		if (GetParent<BluetoothProgram>().pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && GetParent<BluetoothProgram>().pairedList[EDeviceTypeEnum.E_PowerSource].identifier == identifier && DelegateCallbacks.ConnectivityCallBack != null)
		{
			MyWhoosh.ConnectedDevicesData.Initialize();
			MyWhoosh.ConnectedDevicesData.strokeState = StrokeStateEnum.INACTIVE;
			MyWhoosh.ConnectedDevicesData.strokeLength = 0;
			MyWhoosh.ConnectedDevicesData.strokeTime = 0f;
			DelegateCallbacks.ConnectivityCallBack(MyWhoosh.ConnectedDevicesData);
		}
		if (GetParent<BluetoothProgram>().pairedList.ContainsKey(EDeviceTypeEnum.E_SecondaryPower) && GetParent<BluetoothProgram>().pairedList[EDeviceTypeEnum.E_SecondaryPower].identifier == identifier && DelegateCallbacks.ConnectivityCallBack != null && MyWhoosh.ConnectedDevicesData.power <= 0)
		{
			DelegateCallbacks.ConnectivityCallBack(new ConnectedDevicesData
			{
				power = 0
			});
		}
		if (isConnectionStatusChangedSubscribed)
		{
			WindowsRuntimeMarshal.RemoveEventHandler<TypedEventHandler<BluetoothLEDevice, object>>((Action<EventRegistrationToken>)bluetoothDevice.remove_ConnectionStatusChanged, (TypedEventHandler<BluetoothLEDevice, object>)Device_ConnectionStatusChanged);
			isConnectionStatusChangedSubscribed = false;
		}
		if (isDisconnectRequested)
		{
			bluetoothDevice = null;
			GC.Collect();
			return;
		}
		isDisconnectUnexpected = true;
		ForceDisableNotifications();
		bluetoothDevice = null;
		GC.Collect();
		if (GetParent<BluetoothProgram>().IsBluetoothEnabled() && (GetParent<BluetoothProgram>().isScanning || IsPaired()))
		{
			Task task = new Task(delegate
			{
				Connect();
			});
			task.Start();
		}
	}

	private bool CanRead(GattCharacteristic characteristic)
	{
		//IL_0001: Unknown result type (might be due to invalid IL or missing references)
		//IL_0006: Unknown result type (might be due to invalid IL or missing references)
		//IL_0007: Unknown result type (might be due to invalid IL or missing references)
		GattCharacteristicProperties characteristicProperties = characteristic.CharacteristicProperties;
		if (((Enum)characteristicProperties).HasFlag((Enum)(object)(GattCharacteristicProperties)2))
		{
			return true;
		}
		return false;
	}

	private bool CanWrite(GattCharacteristic characteristic)
	{
		//IL_0001: Unknown result type (might be due to invalid IL or missing references)
		//IL_0006: Unknown result type (might be due to invalid IL or missing references)
		//IL_0007: Unknown result type (might be due to invalid IL or missing references)
		GattCharacteristicProperties characteristicProperties = characteristic.CharacteristicProperties;
		if (((Enum)characteristicProperties).HasFlag((Enum)(object)(GattCharacteristicProperties)8))
		{
			return true;
		}
		return false;
	}

	private bool CanNotify(GattCharacteristic characteristic)
	{
		//IL_0001: Unknown result type (might be due to invalid IL or missing references)
		//IL_0006: Unknown result type (might be due to invalid IL or missing references)
		//IL_0007: Unknown result type (might be due to invalid IL or missing references)
		GattCharacteristicProperties characteristicProperties = characteristic.CharacteristicProperties;
		if (((Enum)characteristicProperties).HasFlag((Enum)(object)(GattCharacteristicProperties)16))
		{
			return true;
		}
		return false;
	}

	private bool CanIndicate(GattCharacteristic characteristic)
	{
		//IL_0001: Unknown result type (might be due to invalid IL or missing references)
		//IL_0006: Unknown result type (might be due to invalid IL or missing references)
		//IL_0007: Unknown result type (might be due to invalid IL or missing references)
		GattCharacteristicProperties characteristicProperties = characteristic.CharacteristicProperties;
		if (((Enum)characteristicProperties).HasFlag((Enum)(object)(GattCharacteristicProperties)32))
		{
			return true;
		}
		return false;
	}

	private void SetPeripheralNameOnInit()
	{
		if (string.IsNullOrEmpty(sensorName))
		{
			string text = "Device-" + identifier.ToString().Substring(0, 4);
			if (!Regex.IsMatch(text, "\\d"))
			{
				text = text + "-" + identifier.ToString().Substring(0, 4);
			}
			sensorName = text;
			BluetoothProgram.deviceNamesList[identifier] = sensorName;
		}
	}

	private void SetPeripheralNameOnConnect()
	{
		string text = sensorName;
		if (bluetoothDevice != null && !string.IsNullOrEmpty(bluetoothDevice.Name))
		{
			text = bluetoothDevice.Name;
			if (text.Length <= 3)
			{
				text = text + " " + identifier.ToString().Substring(0, 4);
			}
		}
		if (!Regex.IsMatch(text, "\\d"))
		{
			text = text + "-" + identifier.ToString().Substring(0, 4);
		}
		sensorName = text;
		BluetoothProgram.deviceNamesList[identifier] = sensorName;
	}

	private void SetPeripheralNameOnUpdateValue()
	{
		if (bluetoothDevice == null)
		{
			return;
		}
		string text = bluetoothDevice.Name;
		if (string.IsNullOrEmpty(text) || text.Length <= 3)
		{
			if (text.Length > 0 && text.Length <= 3)
			{
				text += " ";
			}
			if (manufacturingNameString.Length > 0)
			{
				text += manufacturingNameString;
				text += " ";
			}
			if (modelNumberString.Length > 0)
			{
				text += modelNumberString;
				text += " ";
			}
			if (serialNumberString.Length > 0)
			{
				text += serialNumberString;
			}
		}
		if (!Regex.IsMatch(text, "\\d"))
		{
			text = text + "-" + identifier.ToString().Substring(0, 4);
		}
		sensorName = text;
		BluetoothProgram.deviceNamesList[identifier] = sensorName;
	}

	public async Task<bool> AskWahooForAnt()
	{
		if (isConnected && wahooCharacteristic != null && await WriteBytes(wahooCharacteristic, new byte[2] { 60, 2 }))
		{
			return true;
		}
		return false;
	}

	public async Task<bool> WriteGrade(float gradeValue, float coefficientResistance)
	{
		if (isConnected && writeCharacteristic != null && !bERGModeState && !bCalibrationState && IsGradeValueUpdated(gradeValue, coefficientResistance))
		{
			try
			{
				if (await WriteBytes(writeCharacteristic, GetDataForCharacteristic(writeCharacteristic, gradeValue, coefficientResistance)))
				{
					return true;
				}
			}
			catch (Exception ex)
			{
				Log("WriteGrade() Exception - Name: " + sensorName + " | Characteristic: " + writeCharacteristic.Uuid.ToString().Substring(4, 4) + " | Exception: " + ex.Message);
			}
		}
		return false;
	}

	public byte[] GetDataForCharacteristic(GattCharacteristic characteristic, float gradeValue, float coefficientResistance)
	{
		byte[] array = null;
		int num = 0;
		gradeValue = Functions.ClampFloat(gradeValue, Constants.MINIMUM_GRADE, Constants.MAXIMUM_GRADE);
		if (gradeValue <= 0.2f && gradeValue >= -0.2f && gradeValue != 0f)
		{
			gradeValue = 0.2f;
		}
		_ = characteristic.Uuid;
		if (characteristic.Uuid.ToString().Equals("00002ad9-0000-1000-8000-00805f9b34fb"))
		{
			if (manufacturingNameString != null && manufacturingNameString.Equals(Constants.WHOOSH_TRAINER_NAME))
			{
				if (gradeMultiplier < 1f)
				{
					gradeMultiplier = 1f;
				}
				gradeValue *= gradeMultiplier;
			}
			if (fitnessMachineFeature.IndoorBikeSimulationParametersSupported)
			{
				num = ((!(gradeValue < (float)Constants.USHORT_MIN)) ? ((int)((float)Constants.USHORT_MIN + gradeValue * 100f)) : ((int)((float)Constants.USHORT_MAX + gradeValue * 100f)));
				int num2 = (int)(coefficientResistance * 10000f);
				int value = (int)(Constants.WIND_SPEED * 1000f);
				int num3 = (int)(Constants.COEFF_WIND_RESISTANCE * 100f);
				array = new byte[7]
				{
					17,
					Functions.GetBytes(value, index: false),
					Functions.GetBytes(value, index: true),
					Functions.GetBytes(num, index: false),
					Functions.GetBytes(num, index: true),
					(byte)num2,
					(byte)num3
				};
			}
		}
		else if (characteristic.Uuid.ToString().Equals("6e40fec3-b5a3-f393-e0a9-e50e24dcca9e"))
		{
			num = (int)(((double)gradeValue + 200.0) * 100.0);
			byte b = (byte)(int)(coefficientResistance * 20000f);
			array = new byte[13];
			array[0] = 164;
			array[1] = 9;
			array[2] = 79;
			array[3] = 5;
			array[4] = 51;
			array[5] = byte.MaxValue;
			array[6] = byte.MaxValue;
			array[7] = byte.MaxValue;
			array[8] = byte.MaxValue;
			array[9] = Functions.GetBytes(num, index: false);
			array[10] = Functions.GetBytes(num, index: true);
			array[11] = b;
			array[12] = Functions.CalculateXORCheckSum(array, 12);
		}
		else if (characteristic.Uuid.ToString().Equals("a026e005-0a7d-4ab3-97fa-f1500f9feb8b"))
		{
			num = (int)(((double)gradeValue * 0.01 + 1.0) * (double)Constants.SHORT_MAX);
			array = new byte[3]
			{
				70,
				Functions.GetBytes(num, index: false),
				Functions.GetBytes(num, index: true)
			};
		}
		if (array == null)
		{
			return new byte[0];
		}
		return array;
	}

	public async Task WriteZeroGrade(GattCharacteristic characteristic)
	{
		byte[] bufferData = null;
		if (isConnected && characteristic != null)
		{
			if (characteristic.Uuid.ToString().Equals("00002ad9-0000-1000-8000-00805f9b34fb"))
			{
				Log("WriteZeroGrade()");
				bufferData = ((!bHandShakedFTMS) ? new byte[1] : GetDataForCharacteristic(characteristic, 0.1f, 0.004f));
			}
			else if (characteristic.Uuid.ToString().Equals("a026e005-0a7d-4ab3-97fa-f1500f9feb8b"))
			{
				bufferData = GetDataForCharacteristic(characteristic, 0.1f, 0.004f);
			}
			else if (characteristic.Uuid.ToString().Equals("6e40fec3-b5a3-f393-e0a9-e50e24dcca9e"))
			{
				bufferData = GetDataForCharacteristic(characteristic, 0.1f, 0.004f);
			}
			await WriteBytes(characteristic, bufferData);
		}
	}

	public void ReadAllSupportedFeatures(GattCharacteristic characteristic, string hex)
	{
		if (characteristic.Uuid.ToString().Equals("00002a65-0000-1000-8000-00805f9b34fb"))
		{
			cyclingPowerFeature.Clear();
			cyclingPowerFeature.ReadCyclingPowerFeature(hex);
			features.hasPowerFrom2A63 = true;
			features.hasSpeedFrom2A63 = cyclingPowerFeature.WheelRevolutionDataSupported;
			features.hasCadenceFrom2A63 = cyclingPowerFeature.CrankRevolutionDataSupported;
			SetDevicePreference();
		}
		else if (characteristic.Uuid.ToString().Equals("00002a5c-0000-1000-8000-00805f9b34fb"))
		{
			cscFeature.Clear();
			cscFeature.ReadCSCFeature(hex);
			features.hasSpeedFrom2A63 = cscFeature.WheelRevolutionDataSupported;
			features.hasCadenceFrom2A5B = cscFeature.CrankRevolutionDataSupported;
			SetDevicePreference();
		}
		else if (characteristic.Uuid.ToString().Equals("00002a54-0000-1000-8000-00805f9b34fb"))
		{
			rscFeature.Clear();
			rscFeature.ReadRSCFeature(hex);
		}
		else if (characteristic.Uuid.ToString().Equals("00002acc-0000-1000-8000-00805f9b34fb"))
		{
			fitnessMachineFeature.Clear();
			fitnessMachineFeature.ReadIndoorBykeDataFeature(hex);
			features.hasPowerFrom2AD2 = fitnessMachineFeature.PowerMeasurementSupported;
			features.hasCadenceFrom2AD2 = fitnessMachineFeature.CadenceSupported;
			features.hasSpeedFrom2AD2 = fitnessMachineFeature.AverageSpeedSupported;
			SetDevicePreference();
		}
		else if (characteristic.Uuid.ToString().Equals("00002ad6-0000-1000-8000-00805f9b34fb"))
		{
			fitnessMachineResistanceRange.Clear();
			fitnessMachineResistanceRange.ReadFitnessResistanceRange(hex);
		}
		else if (characteristic.Uuid.ToString().Equals("00002ad8-0000-1000-8000-00805f9b34fb"))
		{
			fitnessMachinePowerRange.Clear();
			fitnessMachinePowerRange.ReadFitnessPowerRange(hex);
		}
		else if (characteristic.Uuid.ToString().Equals("00002a29-0000-1000-8000-00805f9b34fb"))
		{
			manufacturingNameString = Functions.CovertHexStringToString(hex);
			SetPeripheralNameOnUpdateValue();
		}
		else if (characteristic.Uuid.ToString().Equals("00002a24-0000-1000-8000-00805f9b34fb"))
		{
			modelNumberString = Functions.CovertHexStringToString(hex);
			SetPeripheralNameOnUpdateValue();
		}
		else if (characteristic.Uuid.ToString().Equals("00002a25-0000-1000-8000-00805f9b34fb"))
		{
			serialNumberString = Functions.CovertHexStringToString(hex);
			SetPeripheralNameOnUpdateValue();
		}
	}

	public async Task<bool> RequestSpinDown()
	{
		byte[] array = null;
		calibrationData.Reset();
		try
		{
			if (isConnected && writeCharacteristic != null)
			{
				if (writeCharacteristic.Uuid.ToString().Equals("00002ad9-0000-1000-8000-00805f9b34fb"))
				{
					array = GetSpinDownBytes(writeCharacteristic);
				}
				else if (!writeCharacteristic.Uuid.ToString().Equals("a026e005-0a7d-4ab3-97fa-f1500f9feb8b"))
				{
					writeCharacteristic.Uuid.ToString().Equals("6e40fec3-b5a3-f393-e0a9-e50e24dcca9e");
				}
				if (array != null)
				{
					return await WriteBytes(writeCharacteristic, array);
				}
			}
		}
		catch (Exception)
		{
		}
		return false;
	}

	public void SetCalibrationState(bool state)
	{
		bCalibrationState = state;
		if (!bCalibrationState && isConnected && writeCharacteristic != null)
		{
			WriteZeroGrade(writeCharacteristic).Await();
		}
	}

	public byte[] GetSpinDownBytes(GattCharacteristic characteristic)
	{
		//IL_0002: Unknown result type (might be due to invalid IL or missing references)
		//IL_0008: Expected O, but got Unknown
		byte[] result = null;
		DataWriter val = new DataWriter();
		if (characteristic.Uuid.ToString().Equals("00002ad9-0000-1000-8000-00805f9b34fb"))
		{
			byte[] array = new byte[2] { 19, 1 };
			val.WriteBytes(array);
			return array;
		}
		return result;
	}

	public void SetERGModeState(bool state)
	{
		Log($"SetERGModeState {state}");
		bERGModeState = state;
		byte[] array = null;
		if (isConnected && writeCharacteristic != null)
		{
			if (writeCharacteristic.Uuid.ToString().Equals("00002ad9-0000-1000-8000-00805f9b34fb") || writeCharacteristic.Uuid.ToString().Equals("6e40fec3-b5a3-f393-e0a9-e50e24dcca9e"))
			{
				WriteZeroGrade(writeCharacteristic).Await();
			}
			else if (writeCharacteristic.Uuid.ToString().Equals("a026e005-0a7d-4ab3-97fa-f1500f9feb8b"))
			{
				WriteBytes(bufferData: new byte[2] { 65, 1 }, characteristic: writeCharacteristic).Await();
			}
		}
	}

	public async Task<bool> SetERGTargetPower(int power)
	{
		byte[] array = null;
		bool result = false;
		Log("SetERGTargetPower - Name: " + sensorName + " | Power:" + power);
		if (features.hasControllable && writeCharacteristic != null && bERGModeState)
		{
			if (writeCharacteristic.Uuid.ToString().Equals("00002ad9-0000-1000-8000-00805f9b34fb"))
			{
				array = new byte[3]
				{
					5,
					Functions.GetBytes(power, index: false),
					Functions.GetBytes(power, index: true)
				};
			}
			else if (writeCharacteristic.Uuid.ToString().Equals("a026e005-0a7d-4ab3-97fa-f1500f9feb8b"))
			{
				array = new byte[3]
				{
					66,
					Functions.GetBytes(power, index: false),
					Functions.GetBytes(power, index: true)
				};
			}
			else if (writeCharacteristic.Uuid.ToString().Equals("6e40fec3-b5a3-f393-e0a9-e50e24dcca9e"))
			{
				array = new byte[13];
				array[0] = 164;
				array[1] = 9;
				array[2] = 79;
				array[3] = 5;
				array[4] = 49;
				array[5] = byte.MaxValue;
				array[6] = byte.MaxValue;
				array[7] = byte.MaxValue;
				array[8] = byte.MaxValue;
				array[9] = byte.MaxValue;
				array[10] = Functions.GetBytes(power * 4, index: false);
				array[11] = Functions.GetBytes(power * 4, index: true);
				array[12] = Functions.CalculateXORCheckSum(array, 12);
			}
		}
		if (array != null)
		{
			result = await WriteBytes(writeCharacteristic, array);
		}
		return result;
	}

	public async Task<bool> SetTreadmillSpeed(float speed)
	{
		byte[] array = null;
		bool result = false;
		if (wahooCharacteristic != null)
		{
			array = new byte[1] { 1 };
		}
		if (array != null)
		{
			result = await WriteBytes(wahooCharacteristic, array);
		}
		return result;
	}

	public byte[] GetGradeForKickrRun(float gradeValue)
	{
		byte[] array = null;
		int num = 0;
		gradeValue = Functions.ClampFloat(gradeValue, -3f, 15f);
		num = ((!(gradeValue < (float)Constants.USHORT_MIN)) ? ((int)((float)Constants.USHORT_MIN + gradeValue * 100f)) : ((int)((float)Constants.USHORT_MAX + gradeValue * 100f)));
		return new byte[3]
		{
			17,
			Functions.GetBytes(num, index: false),
			Functions.GetBytes(num, index: true)
		};
	}

	public async Task<bool> SetTreadmillGrade(float grade)
	{
		byte[] array = null;
		bool result = false;
		if (wahooCharacteristic != null)
		{
			array = GetGradeForKickrRun(grade);
		}
		if (array != null)
		{
			result = await WriteBytes(wahooCharacteristic, array);
		}
		return result;
	}

	public async Task<bool> MillGradeStep(bool IsStepUp, bool IsHighStep)
	{
		byte[] bytesData = null;
		bool result = false;
		if (wahooCharacteristic != null)
		{
			bytesData = new byte[1] { 16 };
		}
		if (bytesData != null)
		{
			result = await WriteBytes(wahooCharacteristic, bytesData);
		}
		if (wahooCharacteristic != null)
		{
			bytesData = new byte[2];
			if (IsStepUp)
			{
				bytesData[0] = 20;
			}
			else
			{
				bytesData[0] = 21;
			}
			if (IsHighStep)
			{
				bytesData[1] = 1;
			}
			else
			{
				bytesData[1] = 0;
			}
		}
		if (bytesData != null)
		{
			result = await WriteBytes(wahooCharacteristic, bytesData);
		}
		return result;
	}

	public async Task<bool> MillSpeedStep(bool IsStepUp, bool IsHighStep)
	{
		byte[] bytesData = null;
		bool result = false;
		if (wahooCharacteristic != null)
		{
			bytesData = new byte[1] { 1 };
		}
		if (bytesData != null)
		{
			result = await WriteBytes(wahooCharacteristic, bytesData);
		}
		if (wahooCharacteristic != null)
		{
			bytesData = new byte[2];
			if (IsStepUp)
			{
				bytesData[0] = 3;
			}
			else
			{
				bytesData[0] = 4;
			}
			if (IsHighStep)
			{
				bytesData[1] = 1;
			}
			else
			{
				bytesData[1] = 0;
			}
		}
		if (bytesData != null)
		{
			result = await WriteBytes(wahooCharacteristic, bytesData);
		}
		return result;
	}

	public async Task<bool> WriteBytes(GattCharacteristic characteristic, byte[] bufferData)
	{
		if (characteristic != null && bufferData != null && isConnected)
		{
			DataWriter val = new DataWriter();
			val.WriteBytes(bufferData);
			try
			{
				if ((int)(await characteristic.WriteValueWithResultAsync(val.DetachBuffer())).Status == 0)
				{
					return true;
				}
				Log("WriteBytes() - Name: " + sensorName + " | Characteristic: " + characteristic.Uuid.ToString().Substring(4, 4) + " Failed to be written.");
			}
			catch
			{
				isConnected = false;
				return isConnected;
			}
		}
		return false;
	}

	public bool IsPaired()
	{
		Dictionary<EDeviceTypeEnum, BluetoothSensor> dictionary = new Dictionary<EDeviceTypeEnum, BluetoothSensor>(GetParent<BluetoothProgram>().pairedList);
		if (dictionary.Count > 0)
		{
			foreach (KeyValuePair<EDeviceTypeEnum, BluetoothSensor> item in dictionary)
			{
				if (item.Value.identifier == identifier)
				{
					dictionary.Clear();
					dictionary = null;
					return true;
				}
			}
		}
		return false;
	}

	public void Subscribe(GattCharacteristic characteristic)
	{
		string key = characteristic.Uuid.ToString();
		if (subscriptions.ContainsKey(key) && subscriptions.TryGetValue(key, out var value) && value != 1)
		{
			subscriptions[key] = 1;
		}
	}

	public void Unsubscribe(GattCharacteristic characteristic)
	{
		string key = characteristic.Uuid.ToString();
		if (subscriptions.ContainsKey(key) && subscriptions.TryGetValue(key, out var value) && value != 0)
		{
			subscriptions[key] = 0;
		}
	}

	public bool IsSubscribed(GattCharacteristic characteristic)
	{
		string key = characteristic.Uuid.ToString();
		if (subscriptions.ContainsKey(key) && subscriptions.TryGetValue(key, out var value) && value == 1)
		{
			return true;
		}
		return false;
	}

	public override SensorDescription GetSensorDescription()
	{
		base.GetSensorDescription();
		desc.HardwareProtocolType = EHardwareProtocolType.E_ProtocolBluetooth;
		return desc;
	}

	private void CreateSteerData()
	{
		sensorSteerModeData = new SteerModeData();
		SteerData steerData = default(SteerData);
		steerData.isIndicatingSteerFound = true;
		steerData.SteerDirection = SteerDirectionStatus.DIR_STRAIGHT;
		steerData.DeviceName = sensorName;
		DelegateCallbacks.SteerModeCallBack(steerData);
		BluetoothProgram.isSteerModeAvailable = true;
	}

	public void ResetRowingSession()
	{
		_sessionStartTime = (_strokeStartTime = null);
		_currentElapsed = (_rowingTimer = TimeSpan.Zero);
		oldDistance = (int)MyWhoosh.ConnectedDevicesData.strokeTime;
	}

	private static ushort ExtractFavAntId(string sensorName)
	{
		int num = sensorName.IndexOf("AssiomaPRO", StringComparison.OrdinalIgnoreCase);
		int num2 = 0;
		if (num >= 0)
		{
			num2 = num + 10;
		}
		int i;
		for (i = num2; i < sensorName.Length && char.IsDigit(sensorName[i]) && i - num2 < 5; i++)
		{
		}
		if (i > num2 && ushort.TryParse(sensorName.Substring(num2, i - num2), out var result))
		{
			return result;
		}
		return 0;
	}

	private void OnSlipFrameEnd()
	{
		if (slipBuffer.Count == 0 || didSlipFrameSkipped)
		{
			return;
		}
		if (slipBuffer.Count < 2)
		{
			slipBuffer.Clear();
			Log($"ReadFaveroTx - Name: {sensorName} | Incomplete message received, discarding. _slipBuf.Count: {slipBuffer.Count}");
			return;
		}
		byte b = slipBuffer[0];
		int num = slipBuffer[1];
		if (b != 17)
		{
			slipBuffer.Clear();
		}
		else if (slipBuffer.Count == 2 + num)
		{
			byte[] array = slipBuffer.GetRange(2, num).ToArray();
			if (array.Length < 3)
			{
				slipBuffer.Clear();
				return;
			}
			int num2 = array[0];
			int num3 = (array[2] << 8) | array[1];
			int num4 = array.Length - 3;
			if (num2 != 2)
			{
				Log($"ReadFaveroTx - Name: {sensorName} | Not a MW message, key: {num2}");
				slipBuffer.Clear();
				return;
			}
			if (num4 != 32)
			{
				slipBuffer.Clear();
				return;
			}
			if (sensorAntId == 0)
			{
				slipBuffer.Clear();
				return;
			}
			byte[] array2 = new byte[32];
			Array.Copy(array, 3, array2, 0, 32);
			ushort[] array3 = new ushort[8] { 47012, 44556, 44302, 46048, 23197, 7765, 51990, 61096 };
			ushort[] array4 = new ushort[4]
			{
				sensorAntId,
				(ushort)num3,
				(ushort)(~sensorAntId),
				(ushort)(~num3)
			};
			for (int i = 0; i < 8; i++)
			{
				array3[i] ^= array4[i % 4];
			}
			byte[] array5 = new byte[16];
			for (int j = 0; j < 8; j++)
			{
				array5[j * 2] = (byte)((array3[j] >> 8) & 0xFF);
				array5[j * 2 + 1] = (byte)(array3[j] & 0xFF);
			}
			byte[] key = array5;
			byte[] array6 = null;
			try
			{
				Aes aes = Aes.Create();
				aes.Mode = CipherMode.ECB;
				aes.Padding = PaddingMode.None;
				aes.Key = key;
				ICryptoTransform cryptoTransform = aes.CreateDecryptor();
				array6 = cryptoTransform.TransformFinalBlock(array2, 0, array2.Length);
			}
			catch
			{
				Log("ReadFaveroTx - Name: " + sensorName + " | AES decryption failed");
				slipBuffer.Clear();
				return;
			}
			if (array6 == null)
			{
				slipBuffer.Clear();
				return;
			}
			if (array6.Length >= 32)
			{
				ushort num5 = 0;
				for (int k = 0; k < 30; k++)
				{
					num5 ^= (ushort)(array6[k] << 8);
					for (int l = 0; l < 8; l++)
					{
						num5 = (((num5 & 0x8000) == 0) ? ((ushort)(num5 << 1)) : ((ushort)((num5 << 1) ^ 0x8005)));
					}
				}
				ushort num6 = (ushort)(array6[30] | (array6[31] << 8));
				ushort num7 = (ushort)((array6[31] << 8) | array6[30]);
				if (num5 != num6)
				{
					slipBuffer.Clear();
					Log($"ReadFaveroTx - Name: {sensorName} | CRC check failed. Calculated: {num5:X4}, Received: {num6:X4}");
					return;
				}
			}
			short num8 = (short)((array6[7] << 8) | array6[6]);
			int num9 = array6[8];
			int num10 = array6[9] | (array6[10] << 8);
			short num11 = (short)((array6[12] << 8) | array6[11]);
			short num12 = (short)((array6[29] << 8) | array6[28]);
			int num13 = array6[13];
			int num14 = array6[14] | (array6[15] << 8);
			uint num15 = (uint)(array6[24] | (array6[25] << 8) | (array6[26] << 16) | (array6[27] << 24));
			DelegateCallbacks.WahooANTCallback($"W+F::{sensorName}::{num8}::{num14}::{num11}::{num12}::{num15}");
			Cadence = num9;
			Power = num10 / 10;
			if (GetParent<BluetoothProgram>().pairedList.ContainsKey(EDeviceTypeEnum.E_PowerSource) && GetParent<BluetoothProgram>().pairedList[EDeviceTypeEnum.E_PowerSource].identifier == identifier)
			{
				PowerInstantCallback();
			}
			Log($"ReadFaveroTx - Name: {sensorName} | AP: {num8} | Cadence: {num9} | PowerW10: {num10} | LPS: {num11} | BalanceR: {num13} | CrankLen: {num14} | AccW10: {num15} | RPS: {num12}");
			slipBuffer.Clear();
		}
		else
		{
			slipBuffer.Clear();
		}
	}

	private void SlipFeedByte(byte b)
	{
		if (didSlipFrameSkipped)
		{
			switch (b)
			{
			case 220:
				slipBuffer.Add(192);
				break;
			case 221:
				slipBuffer.Add(219);
				break;
			}
			didSlipFrameSkipped = false;
			return;
		}
		switch (b)
		{
		case 192:
			OnSlipFrameEnd();
			break;
		case 219:
			didSlipFrameSkipped = true;
			break;
		default:
			slipBuffer.Add(b);
			break;
		}
	}

	public void SetDeviceType(EDeviceTypeEnum deviceType, bool isConnecting)
	{
		sensorDevices[deviceType] = isConnecting;
	}

	public override void ResetAllData()
	{
		base.ResetAllData();
	}

	private void Log(string msg)
	{
		if (Constants.isDebugMode && DelegateCallbacks.LoggerCallback != null)
		{
			DelegateCallbacks.LoggerCallback($"BTDevice::{msg} // ThreadID::{Thread.CurrentThread.ManagedThreadId}");
		}
	}
}
