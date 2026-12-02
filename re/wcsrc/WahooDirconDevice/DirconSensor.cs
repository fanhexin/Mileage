using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Threading;
using System.Threading.Tasks;
using System.Timers;
using Abstracts;
using ConnectivityConstants;
using FunctionsManager;
using WahooDirconManager;
using WahooHelper;

namespace WahooDirconDevice;

public class DirconSensor : SensorBase
{
	private IPAddress WFTNP_IpAddress;

	public string WFTNP_Domain;

	public string WFTNP_ServiceType;

	public string WFTNP_HostName;

	public int WFTNP_Port;

	private NetworkStream WFTNP_Stream;

	public TcpClient WFTNP_Socket;

	private Task<IPAddress[]> ipTask;

	private Task connectTask;

	public bool WFTNP_IsDiscoveringServices;

	public bool WFTNP_AllServicesDiscovered;

	public bool WFTNP_AllCharacteristicsDiscovered;

	public bool WFTNP_AllCharacteristicsRead;

	public bool WFTNP_AllCharacteristicsEnabled;

	public bool WFTNP_AllCharacteristicsDisabled;

	public bool hasControlPoint;

	public bool WFTNP_HandshakeWritten;

	public bool WFTNP_ResetWritten;

	public bool WFTNP_SetIndoorBikeSimulationParametersWritten;

	public bool WFTNP_AllCharacteristicsWritten;

	public string WFTNP_WriteCharacteristic;

	public string WFTNP_ControlPoint;

	public int WFTNP_SequenceNumber;

	public Dictionary<string, int> WFTNP_Services = new Dictionary<string, int>();

	public Dictionary<string, int> WFTNP_Readables = new Dictionary<string, int>();

	public Dictionary<string, int> WFTNP_Notifications = new Dictionary<string, int>();

	public bool ShouldTryToReconnect;

	private System.Timers.Timer reconnectTimer;

	public override SensorDescription GetSensorDescription()
	{
		base.GetSensorDescription();
		desc.Address = $"{identifier}:x:{sensorName}:x:{WFTNP_Domain}:x:{WFTNP_ServiceType}:x:{WFTNP_HostName}:x:{WFTNP_Port}";
		desc.HardwareProtocolType = EHardwareProtocolType.E_ProtocolNetwork;
		return desc;
	}

	public bool IsPaired()
	{
		Dictionary<EDeviceTypeEnum, DirconSensor> dictionary = new Dictionary<EDeviceTypeEnum, DirconSensor>(GetParent<WahooProgram>().pairedList);
		if (dictionary.Count > 0)
		{
			foreach (KeyValuePair<EDeviceTypeEnum, DirconSensor> item in dictionary)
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

	public DirconSensor(WahooProgram parent_, ulong _serialNumber, string _domain, string _type, string _name, string _hostName, int _port)
		: base(parent_, _serialNumber, _name)
	{
		WFTNP_Domain = _domain;
		WFTNP_ServiceType = _type;
		WFTNP_HostName = _hostName;
		WFTNP_Port = _port;
		WFTNP_IsDiscoveringServices = false;
		WFTNP_SequenceNumber = 0;
		WFTNP_AllServicesDiscovered = false;
		WFTNP_AllCharacteristicsDiscovered = false;
		WFTNP_AllCharacteristicsRead = false;
		WFTNP_AllCharacteristicsEnabled = false;
		WFTNP_AllCharacteristicsDisabled = false;
		hasControlPoint = false;
		WFTNP_HandshakeWritten = false;
		WFTNP_ResetWritten = false;
		WFTNP_SetIndoorBikeSimulationParametersWritten = false;
		WFTNP_SequenceNumber = 0;
		Log($"DirconSensor - Address: {identifier}");
	}

	public void Connect()
	{
		if (connectTask != null || GetParent<WahooProgram>().sensorTasks.Count != 0)
		{
			return;
		}
		connectTask = WFTNP_Connect();
		GetParent<WahooProgram>().sensorTasks.Add(connectTask);
		connectTask.GetAwaiter().OnCompleted(delegate
		{
			GetParent<WahooProgram>().sensorTasks.Remove(connectTask);
			Log("Connect - Task is finished. ////////////////////DESTROY//////////////////// ###################################");
			connectTask = null;
			if (ShouldTryToReconnect)
			{
				TryToReconnect();
			}
		});
	}

	public async Task WFTNP_Connect()
	{
		Log($"WFTNP_Connect - Connecting... Socket is null? {WFTNP_Socket == null} | WFTNP_Stream is null? {WFTNP_Stream == null}");
		isDisconnectRequested = false;
		if (isConnected || WFTNP_Socket != null)
		{
			Log("WFTNP_Connect - something from previous connection is still there so try to close socket!!!!");
			WFTNP_SequenceNumber = 0;
			WFTNP_CloseSocket();
			isConnected = false;
		}
		if (!(await ResolveIPAddress()) || !CreateSocketAndStream())
		{
			return;
		}
		isConnected = true;
		Log($"WFTNP_Connect - Connected + WFTNP_SequenceNumber {WFTNP_SequenceNumber} + Stream has data? {WFTNP_Stream.DataAvailable}");
		WahooUtility.WriteBytes(WFTNP_Stream, WahooUtility.DiscoverServices(WFTNP_SequenceNumber++));
		string text = null;
		string text2 = null;
		string hex = "";
		int bytesToRead = 6;
		int bufferOffset = 0;
		byte[] array = new byte[1024];
		try
		{
			while (WFTNP_Socket.Connected && ReadFromStream(WFTNP_Stream, array, ref bufferOffset, ref bytesToRead))
			{
				string text3 = WahooUtility.BytesToHexString(array, bytesToRead);
				hex += text3;
				bufferOffset = 0;
				if (bytesToRead == 6)
				{
					string text4 = hex.Substring(0, 2);
					text = hex.Substring(2, 2);
					string text5 = hex.Substring(4, 2);
					text2 = hex.Substring(6, 2);
					string text6 = hex.Substring(8, 4);
					bytesToRead = int.Parse(text6, NumberStyles.HexNumber);
					Log($"WFTNP_Connect - HEADER: {text4}, {text}, {text5}, {text2}, {text6}, {bytesToRead}");
				}
				else
				{
					string messageBody = hex.Substring(12, hex.Length - 12);
					DispatchMessage(text, text2, messageBody, ref hex, ref bytesToRead);
				}
			}
			Log("WFTNP_Connect - Socket no longer connected this task should end");
		}
		catch (InvalidOperationException e)
		{
			HandleConnectionException(e, "InvalidOperationException");
		}
		catch (IOException e2)
		{
			HandleIOException(e2);
		}
		catch (Exception ex)
		{
			Log("WFTNP_Connect - Connecting Failed ... Normal Exception: " + ex.Message + " attempting to reconnect ...");
			isConnected = false;
			ShouldTryToReconnect = true;
		}
		while (!IsHostAvailable(WFTNP_IpAddress))
		{
		}
	}

	private async Task<bool> ResolveIPAddress()
	{
		try
		{
			if (ipTask != null)
			{
				Log($"ipTask state {ipTask.Status}");
			}
			else if (WFTNP_IpAddress == null)
			{
				ipTask = Dns.GetHostAddressesAsync(WFTNP_HostName);
			}
			else
			{
				ipTask = Dns.GetHostAddressesAsync(WFTNP_IpAddress.ToString());
			}
			IPAddress[] array = await ipTask;
			if (array.Length == 1)
			{
				WFTNP_IpAddress = array[0];
				Log($"WFTNP_Connect - (IPAddress): {WFTNP_IpAddress}");
			}
			else
			{
				for (int i = 0; i < array.Length; i++)
				{
					string text = array[i].ToString();
					if (text.Contains("192.168"))
					{
						WFTNP_IpAddress = array[i];
						Log($"WFTNP_Connect - (IPAddress) @{i}: {WFTNP_IpAddress}:{WFTNP_Port}");
						break;
					}
				}
			}
			return WFTNP_IpAddress != null;
		}
		catch (Exception ex)
		{
			Log("WFTNP_Connect - Exception (IPAddress): " + ex.Message);
			isConnected = false;
			ShouldTryToReconnect = true;
			return false;
		}
	}

	private bool CreateSocketAndStream()
	{
		try
		{
			Log("WFTNP_Connect - Stream&Socket - Try creating socket and stream");
			WFTNP_Socket = new TcpClient(WFTNP_IpAddress.ToString(), WFTNP_Port);
			WFTNP_Stream = WFTNP_Socket.GetStream();
			WFTNP_Socket.SendTimeout = 5000;
			WFTNP_Socket.ReceiveTimeout = 5000;
			Log($"WFTNP_Connect - Stream&Socket - Socket {WFTNP_Socket.Client.Connected} | Stream has data? {WFTNP_Stream.DataAvailable} - on Remote Port {WFTNP_Port}");
			return true;
		}
		catch (Exception ex)
		{
			Log("WFTNP_Connect - Exception (TcpClient): " + ex.Message + " // no internet or trainer is not connected to internet yet");
			isConnected = false;
			ShouldTryToReconnect = true;
			WFTNP_CloseSocket();
			return false;
		}
	}

	private bool ReadFromStream(NetworkStream stream, byte[] buffer, ref int bufferOffset, ref int bytesToRead)
	{
		Log("WFTNP_Connect ----------------------------------------------------------reading from stream--------------------------------------------------------------------");
		if (!stream.CanRead)
		{
			Log("WFTNP_Connect - Can not read from WFTNP_Stream?!!!!");
			return false;
		}
		Log($"WFTNP_Connect - BEFORE BufferOffset: {bufferOffset} | isDisconnectRequested {isDisconnectRequested} | HasData:{stream.DataAvailable} | networkPacketLength: {bytesToRead - bufferOffset}");
		int num = stream.Read(buffer, bufferOffset, bytesToRead - bufferOffset);
		Log($"WFTNP_Connect - AFTERR BufferOffset: {bufferOffset} | bytesRead:{num} | networkPacketLength: {bytesToRead - bufferOffset}");
		if (num == 0)
		{
			Log("WFTNP_Connect - STREAM READ SOCKET IS CLOSED ######################");
			if (isDisconnectRequested)
			{
				Log("Reading has no bytes and isDisconnect is requested");
				WFTNP_Close();
			}
			else
			{
				isConnected = false;
				ShouldTryToReconnect = true;
			}
			return false;
		}
		if (num < bytesToRead - bufferOffset)
		{
			bufferOffset += num;
			Log($"WFTNP_Connect - Name: {sensorName} | No bytes received from the server (trainer). BufferOffset {bufferOffset}, bytesRead: {num}, bytestoRead: {bytesToRead}");
			return true;
		}
		return true;
	}

	private void DispatchMessage(string messageIdentifier, string responseCode, string messageBody, ref string hex, ref int bytesToRead)
	{
		int num = int.Parse(responseCode);
		if (num == 0)
		{
			HandleSuccessResponse(messageIdentifier, messageBody, ref hex, ref bytesToRead);
		}
		else
		{
			HandleErrorResponse(num, messageIdentifier, messageBody, ref hex, ref bytesToRead);
		}
	}

	private void HandleSuccessResponse(string messageIdentifier, string messageBody, ref string hex, ref int bytesToRead)
	{
		switch (messageIdentifier)
		{
		case "01":
			WFTNP_DiscoverServices(messageIdentifier, messageBody);
			ResetProtocolState(ref hex, ref bytesToRead);
			break;
		case "02":
			WFTNP_DiscoverCharacteristics(messageIdentifier, messageBody);
			ResetProtocolState(ref hex, ref bytesToRead);
			break;
		case "03":
			WFTNP_ReadCharacteristics(messageIdentifier, messageBody);
			ResetProtocolState(ref hex, ref bytesToRead);
			break;
		case "04":
			Log("WFTNP_WRITE_CHARACTERISTICS - Name: " + sensorName + " | Message Id: " + messageIdentifier + " | messageBody: " + messageBody);
			ResetProtocolState(ref hex, ref bytesToRead);
			break;
		case "05":
			HandleEnableNotificationsResponse(messageIdentifier, messageBody, ref hex, ref bytesToRead);
			break;
		case "06":
			HandleCharacteristicNotificationsResponse(messageIdentifier, messageBody, ref hex, ref bytesToRead);
			break;
		default:
			Log("WFTNP_Connect - Unknown success message identifier: " + messageIdentifier);
			ResetProtocolState(ref hex, ref bytesToRead);
			break;
		}
	}

	private void HandleErrorResponse(int responseCode, string messageIdentifier, string messageBody, ref string hex, ref int bytesToRead)
	{
		switch (responseCode)
		{
		case 1:
			Log("WFTNP_Connect - WFTNP_UNKNOWN_MESSAGE_TYPE - Name: + " + sensorName + " | Message Id: " + messageIdentifier);
			break;
		case 2:
			Log("WFTNP_Connect - WFTNP_UNEXPECTED_ERROR - Name: + " + sensorName + " | Message Id: " + messageIdentifier);
			break;
		case 3:
			Log("WFTNP_Connect - WFTNP_SEVICE_NOT_FOUND - Name: + " + sensorName + " | Message Id: " + messageIdentifier);
			break;
		case 4:
			HandleCharacteristicNotFoundResponse(messageIdentifier, messageBody);
			break;
		case 5:
			Log("WFTNP_Connect - WFTNP_CHARACTERISTIC_OPERATION_NOT_SUPPORTED - Name: + " + sensorName + " | Message Id: " + messageIdentifier);
			break;
		case 6:
			Log("WFTNP_Connect - WFTNP_CHARACTERISTIC_WRITE_FAILED - Name: + " + sensorName + " | Message Id: " + messageIdentifier);
			break;
		case 7:
			Log("WFTNP_Connect - WFTNP_UNKNOWN_PROTOCOL_VERSION - Name: + " + sensorName + " | Message Id: " + messageIdentifier);
			break;
		default:
			Log($"WFTNP_Connect - Unknown error response code: {responseCode}");
			break;
		}
		ResetProtocolState(ref hex, ref bytesToRead);
	}

	private void HandleCharacteristicNotFoundResponse(string messageIdentifier, string messageBody)
	{
		string text = null;
		if (messageBody.Length < 16)
		{
			return;
		}
		text = WahooUtility.ValidateUUID(messageBody.Substring(0, 32));
		string text2 = text?.Substring(4, 4)?.ToUpper();
		Log("WFTNP_Connect - WFTNP_CHARACTERISTIC_NOT_FOUND - Name: " + sensorName + " | Message Id: " + messageIdentifier + " | Uuid: " + text2);
		if (!(messageIdentifier == "03") || text == null || !WFTNP_Readables.ContainsKey(text))
		{
			return;
		}
		WFTNP_Readables[text] = 1;
		Log("WFTNP_Connect - Marking " + text2 + " as read (CHARACTERISTIC_NOT_FOUND) to advance read loop");
		foreach (KeyValuePair<string, int> wFTNP_Readable in WFTNP_Readables)
		{
			if (wFTNP_Readable.Value == 0)
			{
				string text3 = wFTNP_Readable.Key.Substring(4, 4);
				Log("WFTNP_Connect - Reading next characteristic after error: " + text3);
				WahooUtility.WriteBytes(WFTNP_Stream, WahooUtility.ReadCharacteristic(WFTNP_SequenceNumber++, wFTNP_Readable.Key.Replace("-", "")));
				break;
			}
		}
	}

	private void HandleEnableNotificationsResponse(string messageIdentifier, string messageBody, ref string hex, ref int bytesToRead)
	{
		Log("WFTNP_ENABLE_+_NOTIFICATIONS - Name: " + sensorName + " | Message Id: " + messageIdentifier);
		string text = WahooUtility.ValidateUUID(messageBody.Substring(0, 32));
		string shortCharacteristicUuid = text.Substring(4, 4).ToUpper();
		if (isDisconnectRequested)
		{
			HandleDisableNotificationsCallback(messageIdentifier, text, shortCharacteristicUuid);
			return;
		}
		if (WFTNP_Notifications.ContainsKey(text) && WFTNP_Notifications[text] != 1)
		{
			WFTNP_Notifications[text] = 1;
		}
		bool flag = true;
		foreach (KeyValuePair<string, int> wFTNP_Notification in WFTNP_Notifications)
		{
			if (wFTNP_Notification.Value == 0)
			{
				flag = false;
				string text2 = wFTNP_Notification.Key.ToString();
				Log("WRITE ### WFTNP_ENABLE_+_NOTIFICATIONS_CALLBACK - Name: " + sensorName + " | Message Id: " + messageIdentifier + " | Enabling notification for Characteristics: " + text2 + " ###");
				WahooUtility.WriteBytes(WFTNP_Stream, WahooUtility.EnableCharacteristicNotifications(WFTNP_SequenceNumber++, text2, 1));
				break;
			}
		}
		if (flag)
		{
			Log("WFTNP_ENABLE_+_NOTIFICATIONS - AllNotified Name: " + sensorName);
			WFTNP_AllCharacteristicsEnabled = true;
			StopCheckReconnectivity();
			if (features.hasControllable)
			{
				if (hasControlPoint && WFTNP_ControlPoint != null && WahooUtility.CompareUUID(WFTNP_ControlPoint, "00002ad9-0000-1000-8000-00805f9b34fb"))
				{
					Log("WRITE ### WFTNP_ENABLE_+_NOTIFICATIONS_CALLBACK - Name: " + sensorName + " | Performing Handshake { 0x00 } On Fitness Machine Control Point ###");
					WahooUtility.WriteBytes(WFTNP_Stream, WahooUtility.RequestControl(WFTNP_SequenceNumber++));
				}
				else if (WFTNP_WriteCharacteristic != null)
				{
					Log("WRITE ### WFTNP_ENABLE_+_NOTIFICATIONS_CALLBACK - Name: " + sensorName + " | Performing Reset On " + WFTNP_WriteCharacteristic + " ###");
					WahooUtility.WriteBytes(WFTNP_Stream, WahooUtility.WriteCharacteristic(WFTNP_SequenceNumber++, "00002ad9-0000-1000-8000-00805f9b34fb", 0, 0, 0, 0));
				}
			}
		}
		ResetProtocolState(ref hex, ref bytesToRead);
	}

	private void HandleDisableNotificationsCallback(string messageIdentifier, string characteristicUuid, string shortCharacteristicUuid)
	{
		Log("WFTNP_DISABLE_+_NOTIFICATIONS_CALLBACK - Name: " + sensorName + " | Message Id: " + messageIdentifier + " | Uuid: " + shortCharacteristicUuid);
		if (WFTNP_Notifications.ContainsKey(characteristicUuid) && WFTNP_Notifications[characteristicUuid] != 0)
		{
			WFTNP_Notifications[characteristicUuid] = 0;
		}
		if (WFTNP_Notifications.ContainsKey(characteristicUuid) && WFTNP_Notifications[characteristicUuid] == 1)
		{
			Log("WRITE ### WFTNP_DISABLE_+_NOTIFICATIONS_CALLBACK - Not all notfications are disabled, keep disabling the rest ###");
			WahooUtility.WriteBytes(WFTNP_Stream, WahooUtility.EnableCharacteristicNotifications(WFTNP_SequenceNumber++, characteristicUuid, 0));
			return;
		}
		bool flag = true;
		foreach (KeyValuePair<string, int> wFTNP_Notification in WFTNP_Notifications)
		{
			if (wFTNP_Notification.Value == 1)
			{
				flag = false;
				break;
			}
		}
		if (flag)
		{
			Log("WFTNP_DISABLE_+_NOTIFICATIONS_CALLBACK - Name: " + sensorName + " | Disconnected by the user. // nikhil");
			WFTNP_AllCharacteristicsDisabled = true;
			WFTNP_Close();
		}
	}

	private void HandleCharacteristicNotificationsResponse(string messageIdentifier, string messageBody, ref string hex, ref int bytesToRead)
	{
		int num = messageBody.Length / 2;
		int num2 = num - 16;
		Log("WFTNP_+_NOTIFICATIONS_CALLBACK - bytesLength: " + num + " | hexLength: " + num2 + " | messageLength: " + messageBody.Length);
		if (messageBody.Length < 32 + num2 * 2)
		{
			Log("WFTNP_+_NOTIFICATIONS_CALLBACK - messageBody is too small");
			return;
		}
		string text = WahooUtility.ValidateUUID(messageBody.Substring(0, 32));
		string shortCharacteristicUuid = text.Substring(4, 4).ToUpper();
		string hexValue = messageBody.Substring(32, num2 * 2);
		if (WFTNP_Notifications.ContainsKey(text))
		{
			if (WFTNP_Notifications[text] != 1)
			{
				WFTNP_Notifications[text] = 1;
			}
		}
		else
		{
			Log("WFTNP_+_NOTIFICATIONS_CALLBACK - WFTNP_Notifications does not have " + text);
			WFTNP_Notifications.Add(text, 1);
		}
		ProcessNotificationData(shortCharacteristicUuid, hexValue);
		ResetProtocolState(ref hex, ref bytesToRead);
	}

	private void ProcessNotificationData(string shortCharacteristicUuid, string hexValue)
	{
		if (WahooUtility.CompareUUID(shortCharacteristicUuid, "00002a63-0000-1000-8000-00805f9b34fb") && hexValue.Length >= 8)
		{
			ProcessPowerMeasurementNotification(shortCharacteristicUuid, hexValue);
		}
		else if (WahooUtility.CompareUUID(shortCharacteristicUuid, "00002a5b-0000-1000-8000-00805f9b34fb") && hexValue.Length >= 2)
		{
			ProcessCscMeasurementNotification(shortCharacteristicUuid, hexValue);
		}
		else if (WahooUtility.CompareUUID(shortCharacteristicUuid, "00002a37-0000-1000-8000-00805f9b34fb"))
		{
			Log("WFTNP_+_NOTIFICATIONS_CALLBACK - Heart Rate Measurement");
			hexUtilities.CalculateHeartFrom2A37(hexValue, sensorName);
			Heart = hexUtilities.heartRateFrom2A37;
			Log($"Name: {sensorName} | Heart Rate ({Heart}): {shortCharacteristicUuid}");
		}
		else if (WahooUtility.CompareUUID(shortCharacteristicUuid, "00002ad2-0000-1000-8000-00805f9b34fb"))
		{
			ProcessIndoorBikeDataNotification(shortCharacteristicUuid, hexValue);
		}
		else if (WahooUtility.CompareUUID(shortCharacteristicUuid, "00002ada-0000-1000-8000-00805f9b34fb"))
		{
			Log("WFTNP_+_NOTIFICATIONS_CALLBACK - CHARACTERISTIC_FITNESS_MACHINE_STATUS");
		}
		else if (WahooUtility.CompareUUID(shortCharacteristicUuid, "00002ad9-0000-1000-8000-00805f9b34fb"))
		{
			ProcessControlPointNotification(hexValue);
		}
	}

	private void ProcessPowerMeasurementNotification(string shortUuid, string hexValue)
	{
		Log("WFTNP_+_NOTIFICATIONS_CALLBACK - Cycling Power Measurement");
		if (!features.IsPowerMeasurementFlagRead)
		{
			features.IsPowerMeasurementFlagRead = true;
			string hex = hexValue.Substring(0, 4);
			string text = Functions.ReverseString(Functions.GetBinaryFromHex(hex, 16));
			if (text.Substring(4, 1).Equals("1"))
			{
				features.hasSpeedFrom2A63 = true;
				SetDevicePreference();
			}
			if (text.Substring(5, 1).Equals("1"))
			{
				features.hasCadenceFrom2A63 = true;
				SetDevicePreference();
				GetParent<WahooProgram>().SendConnectCallback(EDeviceTypeEnum.E_Cadence, this).Await();
				Task.Delay(100).Await();
			}
		}
		if (features.getPowerFrom2A63)
		{
			if (ShouldTryToReconnect)
			{
				ShouldTryToReconnect = false;
			}
			hexUtilities.CalculatePowerFrom2A63(hexValue, sensorName);
			Power = hexUtilities.powerFrom2A63;
			if (DelegateCallbacks.ConnectivityCallBack != null)
			{
				PowerInstantCallback();
			}
		}
		if (features.getCadenceFrom2A63)
		{
			hexUtilities.CalculateCadenceFrom2A63(hexValue, sensorName);
			Cadence = hexUtilities.cadenceFrom2A63;
		}
	}

	private void ProcessCscMeasurementNotification(string shortUuid, string hexValue)
	{
		if (!features.IsCSCMeasurementFlagRead)
		{
			features.IsCSCMeasurementFlagRead = true;
			string hex = hexValue.Substring(0, 2);
			string text = Functions.ReverseString(Functions.GetBinaryFromHex(hex, 16));
			if (text.Substring(0, 1).Equals("1"))
			{
				features.hasSpeedFrom2A5B = true;
				SetDevicePreference();
			}
			if (text.Substring(1, 1).Equals("1"))
			{
				features.hasCadenceFrom2A5B = true;
				SetDevicePreference();
				GetParent<WahooProgram>().SendConnectCallback(EDeviceTypeEnum.E_Cadence, this).Await();
				Task.Delay(100).Await();
			}
		}
		if (features.getCadenceFrom2A5B)
		{
			hexUtilities.CalculateCadenceFrom2A5B(hexValue, sensorName);
			Cadence = hexUtilities.cadenceFrom2A5B;
			Log($"Name: {sensorName} | Cadence ({Cadence}): {shortUuid}");
		}
		if (features.getSpeedFrom2A5B)
		{
			hexUtilities.CalculateSpeedFrom2A5B(hexValue, sensorName);
			Speed = hexUtilities.speedFrom2A5B;
			Log($"Name: {sensorName} | Speed ({Speed}): {shortUuid}");
		}
	}

	private void ProcessIndoorBikeDataNotification(string shortUuid, string hexValue)
	{
		if (!features.IsIndoorBikeDataFlagRead)
		{
			features.IsIndoorBikeDataFlagRead = true;
			string hex = hexValue.Substring(0, 4);
			string text = Functions.ReverseString(Functions.GetBinaryFromHex(hex, 16));
			if (text.Substring(6, 1).Equals("1"))
			{
				features.hasPowerFrom2AD2 = true;
				SetDevicePreference();
				GetParent<WahooProgram>().SendConnectCallback(EDeviceTypeEnum.E_PowerSource, this).Await();
				Task.Delay(100).Await();
			}
			if (text.Substring(2, 1).Equals("1"))
			{
				features.hasCadenceFrom2AD2 = true;
				SetDevicePreference();
				GetParent<WahooProgram>().SendConnectCallback(EDeviceTypeEnum.E_Cadence, this).Await();
				Task.Delay(100).Await();
			}
			if (text.Substring(0, 1).Equals("1"))
			{
				features.hasSpeedFrom2AD2 = true;
				SetDevicePreference();
			}
			Log($"WFTNP_+_NOTIFICATIONS_CALLBACK !hasPowerFrom2A63? {!features.hasPowerFrom2A63} && hasControllable? {features.hasControllable}");
			if (!features.hasPowerFrom2A63 && features.hasControllable)
			{
				GetParent<WahooProgram>().SendConnectCallback(EDeviceTypeEnum.E_Controllable, this).Await();
				Task.Delay(100).Await();
			}
			if (!features.hasPowerFrom2A63 && features.hasHeartFrom2A37)
			{
				GetParent<WahooProgram>().SendConnectCallback(EDeviceTypeEnum.E_HeartRate, this).Await();
				Task.Delay(100).Await();
			}
		}
		if (features.getPowerFrom2AD2)
		{
			if (ShouldTryToReconnect)
			{
				ShouldTryToReconnect = false;
			}
			hexUtilities.CalculatePowerFrom2AD2(hexValue, sensorName);
			Power = hexUtilities.powerFrom2AD2;
			if (DelegateCallbacks.ConnectivityCallBack != null)
			{
				PowerInstantCallback();
			}
		}
		if (features.getCadenceFrom2AD2)
		{
			hexUtilities.CalculateCadenceFrom2AD2(hexValue, sensorName);
			Cadence = hexUtilities.cadenceFrom2AD2;
		}
		Log($"WFTNP_+_NOTIFICATIONS_CALLBACK + Power {Power} + Cadence {Cadence}");
	}

	private void ProcessControlPointNotification(string hexValue)
	{
		Log("WFTNP_+_NOTIFICATIONS_CALLBACK - Fitness Machine Control Point");
		if (hexValue.Length >= 6)
		{
			Log("WFTNP_+_NOTIFICATIONS_CALLBACK - Name: " + sensorName + " | Hex: " + hexValue);
			if (!WFTNP_HandshakeWritten && hexValue.Substring(0, 2).Equals("80") && hexValue.Substring(2, 2).Equals("00") && hexValue.Substring(4, 2).Equals("01"))
			{
				Log("WFTNP_+_NOTIFICATIONS_CALLBACK - Name: " + sensorName + " | Handshake Success! Performing Reset on Fitness Machine Control Point");
				WFTNP_HandshakeWritten = true;
				WahooUtility.WriteBytes(WFTNP_Stream, WahooUtility.Reset(WFTNP_SequenceNumber++));
			}
			else if (!WFTNP_ResetWritten && hexValue.Substring(0, 2).Equals("80") && hexValue.Substring(2, 2).Equals("01") && hexValue.Substring(4, 2).Equals("01"))
			{
				Log("WFTNP_+_NOTIFICATIONS_CALLBACK - Name: " + sensorName + " | Reset Success! Performing SetIndoorBikeSimulationParameters");
				WFTNP_ResetWritten = true;
				WahooUtility.WriteBytes(WFTNP_Stream, WahooUtility.WriteCharacteristic(WFTNP_SequenceNumber++, "00002ad9-0000-1000-8000-00805f9b34fb", 0, 0, 0, 0));
			}
			else if (!WFTNP_SetIndoorBikeSimulationParametersWritten && hexValue.Substring(0, 2).Equals("80") && hexValue.Substring(2, 2).Equals("11") && hexValue.Substring(4, 2).Equals("01"))
			{
				Log("WFTNP_+_NOTIFICATIONS_CALLBACK - Name: " + sensorName + " | SetIndoorBikeSimulationParameters Success!");
				WFTNP_SetIndoorBikeSimulationParametersWritten = true;
				WFTNP_AllCharacteristicsWritten = true;
			}
		}
	}

	private void ResetProtocolState(ref string hex, ref int bytesToRead)
	{
		hex = "";
		bytesToRead = 6;
	}

	private void HandleConnectionException(Exception e, string exceptionType)
	{
		Log("WFTNP_Connect - Connecting Failed ... " + exceptionType + ": " + e.Message);
		Power = (Cadence = 0L);
		isConnected = false;
		if (DelegateCallbacks.ConnectivityCallBack != null)
		{
			MyWhoosh.ConnectedDevicesData.power = -1;
			MyWhoosh.ConnectedDevicesData.cadence = 0;
			DelegateCallbacks.ConnectivityCallBack(MyWhoosh.ConnectedDevicesData);
		}
	}

	private void HandleIOException(IOException e)
	{
		Power = (Cadence = 0L);
		isConnected = false;
		if (DelegateCallbacks.ConnectivityCallBack != null)
		{
			MyWhoosh.ConnectedDevicesData.power = -1;
			MyWhoosh.ConnectedDevicesData.cadence = 0;
			DelegateCallbacks.ConnectivityCallBack(MyWhoosh.ConnectedDevicesData);
		}
		Log("WFTNP_Connect - Connecting Failed ... IOException: " + e.Message);
		if (e.InnerException != null && e.InnerException is SocketException)
		{
			SocketException ex = (SocketException)e.InnerException;
			Log($"WFTNP_Connect - ErrorCode: {ex.ErrorCode} | SocketException - {ex.Message}");
			if (ex.ErrorCode == 10004)
			{
				ShouldTryToReconnect = false;
				return;
			}
		}
		if (isDisconnectRequested)
		{
			Log("WFTNP_Connect - Disconnect was requested but exception got caught so try to close socket properly");
			WFTNP_Close();
		}
		else
		{
			ShouldTryToReconnect = true;
		}
	}

	private void PowerInstantCallback()
	{
		MyWhoosh.ConnectedDevicesData.power = (int)Power;
		DelegateCallbacks.ConnectivityCallBack(MyWhoosh.ConnectedDevicesData);
	}

	private void WFTNP_ReadCharacteristics(string messageIdentifier, string messageBody)
	{
		string text = WahooUtility.ValidateUUID(messageBody.Substring(0, 32));
		string text2 = text.Substring(4, 4).ToUpper();
		string text3 = messageBody.Substring(32, messageBody.Length - 32);
		Log("WFNTP_ReadCharacteristics - Name: " + sensorName + " | Message Id: " + messageIdentifier + " | Uuid: " + text2 + " | Hex: " + text3);
		if (WFTNP_Readables[text] != 1)
		{
			WFTNP_Readables[text] = 1;
		}
		if (WahooUtility.CompareUUID(text2, "00002acc-0000-1000-8000-00805f9b34fb"))
		{
			fitnessMachineFeature.ReadIndoorBykeDataFeature(text3);
		}
		else if (WahooUtility.CompareUUID(text2, "00002a65-0000-1000-8000-00805f9b34fb"))
		{
			cyclingPowerFeature.ReadCyclingPowerFeature(text3);
		}
		else if (WahooUtility.CompareUUID(text2, "00002a5c-0000-1000-8000-00805f9b34fb"))
		{
			cscFeature.ReadCSCFeature(text3);
		}
		else if (WahooUtility.CompareUUID(text2, "00002ad4-0000-1000-8000-00805f9b34fb"))
		{
			supportedSpeedRange.ReadSupportedSpeedRange(text3);
		}
		else if (WahooUtility.CompareUUID(text2, "00002ad5-0000-1000-8000-00805f9b34fb"))
		{
			supportedInclinationRange.ReadSupportedInclinationRange(text3);
		}
		else if (WahooUtility.CompareUUID(text2, "00002ad6-0000-1000-8000-00805f9b34fb"))
		{
			fitnessMachineResistanceRange.ReadFitnessResistanceRange(text3);
		}
		else if (WahooUtility.CompareUUID(text2, "00002ad7-0000-1000-8000-00805f9b34fb"))
		{
			supportedHeartRateRange.ReadSupportedHeartRateRange(text3);
		}
		else if (WahooUtility.CompareUUID(text2, "00002ad8-0000-1000-8000-00805f9b34fb"))
		{
			fitnessMachinePowerRange.ReadFitnessPowerRange(text3);
		}
		else if (WahooUtility.CompareUUID(text2, "00002a29-0000-1000-8000-00805f9b34fb"))
		{
			string text4 = Functions.CovertHexStringToString(text3);
			manufacturingNameString = text4;
			Log("WFNTP_ReadCharacteristics - Name: " + sensorName + " | ManufactureNameString: " + manufacturingNameString + " | Hex: " + text3);
		}
		else if (WahooUtility.CompareUUID(text2, "00002a24-0000-1000-8000-00805f9b34fb"))
		{
			string text5 = Functions.CovertHexStringToString(text3);
			modelNumberString = text5;
			Log("WFNTP_ReadCharacteristics - Name: " + sensorName + " | ModelNumberString: " + modelNumberString + " | Hex: " + text3);
		}
		else if (WahooUtility.CompareUUID(text2, "00002a25-0000-1000-8000-00805f9b34fb"))
		{
			string text6 = Functions.CovertHexStringToString(text3);
			serialNumberString = text6;
			Log("WFNTP_ReadCharacteristics - Name: " + sensorName + " | SerialNumberString: " + serialNumberString + " | Hex: " + text3);
		}
		bool flag = true;
		foreach (KeyValuePair<string, int> wFTNP_Readable in WFTNP_Readables)
		{
			if (wFTNP_Readable.Value == 0)
			{
				flag = false;
				string text7 = wFTNP_Readable.Key.Substring(4, 4);
				Log("WFNTP_ReadCharacteristics - Name: " + sensorName + " | Message Id: " + messageIdentifier + " | Reading for Characteristics: " + text7);
				WahooUtility.WriteBytes(WFTNP_Stream, WahooUtility.ReadCharacteristic(WFTNP_SequenceNumber++, wFTNP_Readable.Key.Replace("-", "")));
				break;
			}
		}
		if (!flag)
		{
			return;
		}
		WFTNP_AllCharacteristicsRead = true;
		if (WFTNP_Notifications.Count <= 0)
		{
			return;
		}
		foreach (KeyValuePair<string, int> wFTNP_Notification in WFTNP_Notifications)
		{
			if (wFTNP_Notification.Value == 0)
			{
				string text8 = wFTNP_Notification.Key.ToString();
				Log("WRITE ### WFNTP_ReadCharacteristics - Name: " + sensorName + " | Message Id: " + messageIdentifier + " | Enabling notification for Characteristics: " + text8 + " ###");
				WahooUtility.WriteBytes(WFTNP_Stream, WahooUtility.EnableCharacteristicNotifications(WFTNP_SequenceNumber++, text8, 1));
				break;
			}
		}
	}

	private void WFTNP_DiscoverCharacteristics(string messageIdentifier, string messageBody)
	{
		string text = WahooUtility.ValidateUUID(messageBody.Substring(0, 32));
		string text2 = text.Substring(4, 4);
		Log("WFTNP_DiscoverCharacteristics - Name: " + sensorName + " | Message Id: " + messageIdentifier + " | Following characteristics are discovered for Service: " + text + " | short: " + text2);
		if (WFTNP_Services.ContainsKey(text))
		{
			if (WFTNP_Services[text] != 1)
			{
				WFTNP_Services[text] = 1;
			}
		}
		else
		{
			WFTNP_Services.Add(text, 1);
		}
		string text3 = messageBody.Substring(32, messageBody.Length - 32);
		int num = text3.Length / 34;
		for (int i = 0; i < num; i++)
		{
			string text4 = text3.Substring(i * 34, 34);
			string text5 = WahooUtility.ValidateUUID(text4.Substring(0, 32));
			string hex = text4.Substring(32, 2);
			string text6 = text5.Substring(4, 4).ToUpper();
			string text7 = Functions.ReverseString(Functions.GetBinaryFromHex(hex, 16));
			bool flag = text7.Substring(0, 1).Equals("1");
			bool flag2 = text7.Substring(1, 1).Equals("1");
			bool flag3 = text7.Substring(2, 1).Equals("1");
			Log("WFTNP_DiscoverCharacteristics - Name: " + sensorName + " | Service: " + text2 + " | Readable Characteristic: " + text6 + " | propertyBinary: " + text7);
			if ((WahooUtility.CompareUUID(text6, "00002acc-0000-1000-8000-00805f9b34fb") || WahooUtility.CompareUUID(text6, "00002a65-0000-1000-8000-00805f9b34fb") || WahooUtility.CompareUUID(text6, "00002a5c-0000-1000-8000-00805f9b34fb") || WahooUtility.CompareUUID(text6, "00002ad4-0000-1000-8000-00805f9b34fb") || WahooUtility.CompareUUID(text6, "00002ad5-0000-1000-8000-00805f9b34fb") || WahooUtility.CompareUUID(text6, "00002ad6-0000-1000-8000-00805f9b34fb") || WahooUtility.CompareUUID(text6, "00002ad7-0000-1000-8000-00805f9b34fb") || WahooUtility.CompareUUID(text6, "00002ad8-0000-1000-8000-00805f9b34fb") || WahooUtility.CompareUUID(text6, "00002a29-0000-1000-8000-00805f9b34fb") || WahooUtility.CompareUUID(text6, "00002a24-0000-1000-8000-00805f9b34fb") || WahooUtility.CompareUUID(text6, "00002a25-0000-1000-8000-00805f9b34fb")) && flag && !WFTNP_Readables.ContainsKey(text5))
			{
				WFTNP_Readables[text5] = 0;
				Log("WFTNP_DiscoverCharacteristics - Name: " + sensorName + " | Service: " + text2 + " | Characteristic: " + text6 + " (Readable)");
			}
			if ((WahooUtility.CompareUUID(text6, "00002ad9-0000-1000-8000-00805f9b34fb") || WahooUtility.CompareUUID(text6, "6e40fec3-b5a3-f393-e0a9-e50e24dcca9e") || WahooUtility.CompareUUID(text6, "a026e005-0a7d-4ab3-97fa-f1500f9feb8b")) && flag2)
			{
				Log("WFTNP_DiscoverCharacteristics - Name: " + sensorName + " | Service: " + text2 + " | Characteristic: " + text6 + " (Writable) or Controllable");
				features.hasControllable = true;
				if (WahooUtility.CompareUUID(text6, "00002ad9-0000-1000-8000-00805f9b34fb"))
				{
					Log("WFTNP_DiscoverCharacteristics - 2ad9 and WFTNP_ControlPoint should be true ####################");
					hasControlPoint = true;
					WFTNP_ControlPoint = "00002ad9-0000-1000-8000-00805f9b34fb";
				}
				else if (WahooUtility.CompareUUID(text6, "6e40fec3-b5a3-f393-e0a9-e50e24dcca9e"))
				{
					WFTNP_WriteCharacteristic = "6e40fec3-b5a3-f393-e0a9-e50e24dcca9e";
				}
				else if (WahooUtility.CompareUUID(text6, "a026e005-0a7d-4ab3-97fa-f1500f9feb8b"))
				{
					WFTNP_WriteCharacteristic = "a026e005-0a7d-4ab3-97fa-f1500f9feb8b";
				}
				if (features.hasPowerFrom2A63 || features.hasPowerFrom2AD2)
				{
					GetParent<WahooProgram>().SendConnectCallback(EDeviceTypeEnum.E_Controllable, this).Await();
					Task.Delay(100).Await();
				}
			}
			if ((WahooUtility.CompareUUID(text6, "00002ad9-0000-1000-8000-00805f9b34fb") || WahooUtility.CompareUUID(text6, "00002ada-0000-1000-8000-00805f9b34fb") || WahooUtility.CompareUUID(text6, "00002ad2-0000-1000-8000-00805f9b34fb") || WahooUtility.CompareUUID(text6, "00002a63-0000-1000-8000-00805f9b34fb") || WahooUtility.CompareUUID(text6, "00002a5b-0000-1000-8000-00805f9b34fb") || WahooUtility.CompareUUID(text6, "00002a37-0000-1000-8000-00805f9b34fb")) && flag3 && !WFTNP_Notifications.ContainsKey(text5))
			{
				WFTNP_Notifications[text5] = 0;
			}
		}
		bool flag4 = true;
		foreach (KeyValuePair<string, int> wFTNP_Service in WFTNP_Services)
		{
			if (wFTNP_Service.Value == 0)
			{
				flag4 = false;
				string text8 = wFTNP_Service.Key.Substring(4, 4);
				WahooUtility.WriteBytes(WFTNP_Stream, WahooUtility.DiscoverCharacteristics(WFTNP_SequenceNumber++, wFTNP_Service.Key.Replace("-", "")));
				break;
			}
		}
		if (flag4)
		{
			WFTNP_AllCharacteristicsDiscovered = true;
			if (WFTNP_Readables.Count > 0)
			{
				string[] array = new string[WFTNP_Readables.Count];
				WFTNP_Readables.Keys.CopyTo(array, 0);
				string text9 = array[0];
				string text10 = text9.Substring(4, 4);
				WahooUtility.WriteBytes(WFTNP_Stream, WahooUtility.ReadCharacteristic(WFTNP_SequenceNumber++, text9.Replace("-", "")));
			}
			else if (WFTNP_Notifications.Count > 0)
			{
				string[] array2 = new string[WFTNP_Notifications.Count];
				WFTNP_Notifications.Keys.CopyTo(array2, 0);
				string text11 = array2[0];
				string text12 = text11.Substring(4, 4);
				WahooUtility.WriteBytes(WFTNP_Stream, WahooUtility.EnableCharacteristicNotifications(WFTNP_SequenceNumber++, text11.Replace("-", ""), 1));
			}
		}
	}

	private void WFTNP_DiscoverServices(string messageIdentifier, string messageBody)
	{
		int num = messageBody.Length / 32;
		for (int i = 0; i < num; i++)
		{
			string text = WahooUtility.ValidateUUID(messageBody.Substring(i * 32, 32));
			string text2 = text.Substring(4, 4).ToUpper();
			if ((WahooUtility.CompareUUID(text2, "00001818-0000-1000-8000-00805f9b34fb") || WahooUtility.CompareUUID(text2, "00001826-0000-1000-8000-00805f9b34fb") || WahooUtility.CompareUUID(text2, "00001816-0000-1000-8000-00805f9b34fb") || WahooUtility.CompareUUID(text2, "0000180d-0000-1000-8000-00805f9b34fb") || WahooUtility.CompareUUID(text2, "0000180a-0000-1000-8000-00805f9b34fb")) && !WFTNP_Services.ContainsKey(text))
			{
				WFTNP_Services[text] = 0;
				Log("WFTNP_DiscoverServices - Name: " + sensorName + " | Message Id: " + messageIdentifier + " | Service: " + text + " | ShortUuid: " + text2);
			}
		}
		if (WFTNP_Services.ContainsKey(WahooUtility.ValidateUUID("00001826-0000-1000-8000-00805f9b34fb")) && WFTNP_Services.ContainsKey(WahooUtility.ValidateUUID("00001818-0000-1000-8000-00805f9b34fb")))
		{
			WFTNP_Services.Remove(WahooUtility.ValidateUUID("00001818-0000-1000-8000-00805f9b34fb"));
		}
		else if (WFTNP_Services.ContainsKey(WahooUtility.ValidateUUID("00001818-0000-1000-8000-00805f9b34fb")))
		{
			features.hasPowerFrom2A63 = true;
			SetDevicePreference();
			GetParent<WahooProgram>().SendConnectCallback(EDeviceTypeEnum.E_PowerSource, this).Await();
			Task.Delay(100).Await();
		}
		if (WFTNP_Services.Count > 0)
		{
			WFTNP_AllServicesDiscovered = true;
			string[] array = new string[WFTNP_Services.Count];
			WFTNP_Services.Keys.CopyTo(array, 0);
			string text3 = array[0];
			string text4 = text3.Substring(4, 4);
			Log("WRITE ### WFTNP_DiscoverServices - WE GOT SERVICES - Name: " + sensorName + " | Message Id: " + messageIdentifier + " | Discovering characteristics for Service: " + text4 + " ###");
			WahooUtility.WriteBytes(WFTNP_Stream, WahooUtility.DiscoverCharacteristics(WFTNP_SequenceNumber++, text3.Replace("-", "")));
		}
		else
		{
			Log("WFTNP_DiscoverServices - Service count is ZERO 00000000 ///// service count /./////");
		}
	}

	private bool IsHostAvailable(IPAddress hostAddress)
	{
		bool result = false;
		using (Ping ping = new Ping())
		{
			try
			{
				result = ping.Send(hostAddress, 1000).Status == IPStatus.Success;
			}
			catch (Exception ex)
			{
				Log("IsHostAvailable - exception " + ex.Message);
				result = false;
			}
		}
		return result;
	}

	public void WFTNP_CloseStream()
	{
		if (WFTNP_Stream == null)
		{
			return;
		}
		try
		{
			WFTNP_Stream.Close();
			WFTNP_Stream.Dispose();
		}
		catch (Exception ex)
		{
			Log("WFTNP_CloseStream - exception " + ex.Message);
		}
		finally
		{
			WFTNP_Stream = null;
		}
	}

	public void WFTNP_CloseSocket()
	{
		if (WFTNP_Socket == null)
		{
			return;
		}
		try
		{
			WFTNP_Socket.Close();
			WFTNP_Socket.Dispose();
		}
		catch (IOException ex)
		{
			Log("WFTNP_CloseSocket - IOException " + ex.Message);
		}
		finally
		{
			WFTNP_Socket = null;
		}
	}

	public void WFTNP_Close()
	{
		Log("WFTNP_Close - Name: " + sensorName);
		isConnected = false;
		ResetAllData();
		WFTNP_Notifications.Clear();
		WFTNP_Readables.Clear();
		WFTNP_Services.Clear();
		WFTNP_SequenceNumber = 0;
		WFTNP_IsDiscoveringServices = false;
		isDisconnectRequested = false;
		WFTNP_AllServicesDiscovered = false;
		WFTNP_AllCharacteristicsDiscovered = false;
		WFTNP_AllCharacteristicsRead = false;
		WFTNP_AllCharacteristicsEnabled = false;
		WFTNP_AllCharacteristicsWritten = false;
		WFTNP_AllCharacteristicsDisabled = false;
		WFTNP_HandshakeWritten = false;
		WFTNP_ResetWritten = false;
		WFTNP_SetIndoorBikeSimulationParametersWritten = false;
		WFTNP_WriteCharacteristic = null;
		WFTNP_ControlPoint = null;
		features.hasPowerFrom2A63 = false;
		features.hasCadenceFrom2A63 = false;
		features.hasControllable = false;
		features.hasCadenceFrom2A5B = false;
		features.hasCadenceFrom2AD2 = false;
		features.hasHeartFrom2A37 = false;
		hasControlPoint = false;
		if (!ShouldTryToReconnect)
		{
			WFTNP_CloseSocket();
		}
		if (GetParent<WahooProgram>().services.ContainsKey(WFTNP_HostName))
		{
			GetParent<WahooProgram>().services.Remove(WFTNP_HostName);
		}
		Log($"WFTNP_Close - CLOSING - Stream is null? {WFTNP_Stream == null} - Socket is null {WFTNP_Socket == null} | HashCode {GetHashCode()}");
	}

	private byte[] WFTNP_GetDataForCharacteristic(string _uuid, float _grade, float _coefficientOfRollingResistance)
	{
		int num = 0;
		int num2 = 0;
		byte b = 0;
		byte b2 = 0;
		_grade = Functions.ClampFloat(_grade, Constants.MINIMUM_GRADE, Constants.MAXIMUM_GRADE);
		if (_grade < (float)Constants.USHORT_MIN)
		{
			_grade *= 0.5f;
		}
		if (_grade <= 0.2f && _grade >= -0.2f)
		{
			_grade = 0.2f;
		}
		if (WahooUtility.CompareUUID(_uuid, "00002ad9-0000-1000-8000-00805f9b34fb"))
		{
			if (manufacturingNameString != null && manufacturingNameString.Equals(Constants.WHOOSH_TRAINER_NAME))
			{
				if (gradeMultiplier < 1f)
				{
					gradeMultiplier = 1f;
				}
				_grade *= gradeMultiplier;
			}
			Log($"###///### grade by indoor bike simulation supported? {fitnessMachineFeature.IndoorBikeSimulationParametersSupported}");
			if (fitnessMachineFeature.IndoorBikeSimulationParametersSupported)
			{
				num2 = ((!(_grade < (float)Constants.USHORT_MIN)) ? ((int)((float)Constants.USHORT_MIN + _grade * 100f)) : ((int)((float)Constants.USHORT_MAX + _grade * 100f)));
				b = (byte)(int)(_coefficientOfRollingResistance * 10000f);
				num = (int)(Constants.WIND_SPEED * 1000f);
				b2 = (byte)(int)(Constants.COEFF_WIND_RESISTANCE * 100f);
				Log($"####///### bytes for grade {num2} wind {num} coeff {b} wind {b2} ####///###");
				return WahooUtility.WriteCharacteristic(WFTNP_SequenceNumber++, "00002ad9-0000-1000-8000-00805f9b34fb", num, num2, b, b2);
			}
		}
		else
		{
			if (WahooUtility.CompareUUID(_uuid, "a026e005-0a7d-4ab3-97fa-f1500f9feb8b"))
			{
				num2 = (int)(_grade * 0.01f + 1f) * Constants.SHORT_MAX;
				return WahooUtility.WriteCharacteristic(WFTNP_SequenceNumber++, "a026e005-0a7d-4ab3-97fa-f1500f9feb8b", 0, num2, 0, 0);
			}
			if (WahooUtility.CompareUUID(_uuid, "6e40fec3-b5a3-f393-e0a9-e50e24dcca9e"))
			{
				num2 = (int)(((double)_grade + 200.0) * 100.0);
				b = (byte)(int)(_coefficientOfRollingResistance * 20000f);
				return WahooUtility.WriteCharacteristic(WFTNP_SequenceNumber++, "6e40fec3-b5a3-f393-e0a9-e50e24dcca9e", 0, num2, b, 0);
			}
		}
		return new byte[0];
	}

	public void WFTNP_Disconnect()
	{
		bool flag = false;
		foreach (KeyValuePair<EDeviceTypeEnum, DirconSensor> paired in GetParent<WahooProgram>().pairedList)
		{
			if (identifier == paired.Value.identifier)
			{
				flag = true;
				break;
			}
		}
		if (flag && !ShouldTryToReconnect)
		{
			return;
		}
		isDisconnectRequested = true;
		if (WFTNP_Notifications.Count > 0)
		{
			foreach (KeyValuePair<string, int> wFTNP_Notification in WFTNP_Notifications)
			{
				if (wFTNP_Notification.Value == 1)
				{
					string text = wFTNP_Notification.Key.ToString();
					WahooUtility.WriteBytes(WFTNP_Stream, WahooUtility.EnableCharacteristicNotifications(WFTNP_SequenceNumber++, wFTNP_Notification.Key, 0));
					break;
				}
			}
			return;
		}
		Log("WFTNP_Disconnect - Name: " + sensorName + " | Closed, no notifications found.");
		WFTNP_Close();
	}

	public void WFTNP_ForceDisconnect()
	{
		Log(string.Format("{0} - Notification count: {1}", "WFTNP_ForceDisconnect", WFTNP_Notifications.Count));
		isDisconnectRequested = true;
		if (WFTNP_Notifications.Count > 0)
		{
			foreach (KeyValuePair<string, int> wFTNP_Notification in WFTNP_Notifications)
			{
				if (wFTNP_Notification.Value == 1)
				{
					string text = wFTNP_Notification.Key.ToString();
					WahooUtility.WriteBytes(WFTNP_Stream, WahooUtility.EnableCharacteristicNotifications(WFTNP_SequenceNumber++, wFTNP_Notification.Key, 0));
					break;
				}
			}
			return;
		}
		Log("WFTNP_Disconnect - Name: " + sensorName + " | Closed, no notifications found.");
		WFTNP_Close();
	}

	public void WFTNP_ForceDisconnectTest()
	{
		Log(string.Format("{0} - Notification count: {1}", "WFTNP_ForceDisconnect", WFTNP_Notifications.Count));
		isDisconnectRequested = true;
		if (WFTNP_Notifications.Count > 0)
		{
			foreach (KeyValuePair<string, int> wFTNP_Notification in WFTNP_Notifications)
			{
				if (wFTNP_Notification.Value == 1)
				{
					string text = wFTNP_Notification.Key.ToString();
					WahooUtility.WriteBytes(WFTNP_Stream, WahooUtility.EnableCharacteristicNotifications(WFTNP_SequenceNumber++, wFTNP_Notification.Key, 0));
				}
			}
		}
		else
		{
			Log("WFTNP_Disconnect - Name: " + sensorName + " | Closed, no notifications found.");
			WFTNP_Close();
		}
		ShouldTryToReconnect = false;
		Connect();
	}

	public void WFTNP_WriteGrade(float gradeValue, float coefficientResistance)
	{
		Log($"WFTNP_WriteGrade: isConnected {isConnected} grade {gradeValue} hasControlPoint {hasControlPoint} WFTNP_ControlPoint {WFTNP_ControlPoint} !bERGModeState {!bERGModeState} !bCalibrationState {!bCalibrationState} #####");
		if (isConnected && ((hasControlPoint && WFTNP_ControlPoint != null) || WFTNP_WriteCharacteristic != null) && !bERGModeState && !bCalibrationState && IsGradeValueUpdated(gradeValue, coefficientResistance))
		{
			Log("WFTNP_WriteGrade __ TRY TO CREATE BYTE ARRAY ###///###");
			byte[] array = WFTNP_GetDataForCharacteristic((WFTNP_ControlPoint != null) ? WFTNP_ControlPoint : WFTNP_WriteCharacteristic, gradeValue, coefficientResistance);
			Log("WFTNP_WriteGrade: " + WahooUtility.BytesToHexString(array) + " ###///##");
			WahooUtility.WriteBytes(WFTNP_Stream, array);
		}
	}

	public void WFTNP_WriteZeroGrade(string characteristic)
	{
		Log("WFTNP_WriteZeroGrade");
		byte[] data = null;
		if (isConnected && characteristic != null)
		{
			if (characteristic.Equals("00002ad9-0000-1000-8000-00805f9b34fb"))
			{
				Log($"WFTNP_WriteZeroGrade // 2ad9 is here and bHandShakedFTMS {bHandShakedFTMS} & WFTNP_HandshakeWritten {WFTNP_HandshakeWritten}");
				data = ((!WFTNP_HandshakeWritten) ? new byte[1] : WFTNP_GetDataForCharacteristic("00002ad9-0000-1000-8000-00805f9b34fb", 0.1f, 0.004f));
			}
			else if (characteristic.Equals("a026e005-0a7d-4ab3-97fa-f1500f9feb8b"))
			{
				data = WFTNP_GetDataForCharacteristic("a026e005-0a7d-4ab3-97fa-f1500f9feb8b", 0.1f, 0.004f);
			}
			else if (characteristic.Equals("6e40fec3-b5a3-f393-e0a9-e50e24dcca9e"))
			{
				data = WFTNP_GetDataForCharacteristic("6e40fec3-b5a3-f393-e0a9-e50e24dcca9e", 0.1f, 0.004f);
			}
			WahooUtility.WriteBytes(WFTNP_Stream, data);
		}
	}

	public bool WFTNP_SupportsErgometer()
	{
		Log("WFTNP_SupportsErgometer");
		if (isConnected && features.hasControllable)
		{
			if (hasControlPoint && WFTNP_ControlPoint != null && WahooUtility.CompareUUID(WFTNP_ControlPoint, "00002ad9-0000-1000-8000-00805f9b34fb"))
			{
				Log($"WFTNP_SupportsErgometer // 2ad9 and FTMS PTSS? {fitnessMachineFeature.PowerTargetSettingSupported} #####");
				if (fitnessMachineFeature.PowerTargetSettingSupported)
				{
					return true;
				}
			}
			else
			{
				if (WFTNP_WriteCharacteristic != null && WahooUtility.CompareUUID(WFTNP_WriteCharacteristic, "6e40fec3-b5a3-f393-e0a9-e50e24dcca9e"))
				{
					return true;
				}
				if (WFTNP_WriteCharacteristic != null && WahooUtility.CompareUUID(WFTNP_WriteCharacteristic, "a026e005-0a7d-4ab3-97fa-f1500f9feb8b"))
				{
					Log("WFTNP_SupportsErgometer // a026e005");
					return true;
				}
			}
		}
		return false;
	}

	public bool WFTNP_SupportsSpinDownCalibration()
	{
		if (isConnected && features.hasControllable && hasControlPoint && WFTNP_ControlPoint != null && WahooUtility.CompareUUID(WFTNP_ControlPoint, "00002ad9-0000-1000-8000-00805f9b34fb"))
		{
			_ = fitnessMachineFeature.SpinDownControlSupported;
			return false;
		}
		return false;
	}

	public void WFTNP_SetERGModeState(bool state)
	{
		Log("WFTNP_SetERGModeState: " + (state ? "TRUE" : "FALSE") + " | Name:" + sensorName);
		bERGModeState = state;
		if (isConnected && features.hasControllable)
		{
			Log("WFTNP_SetERGModeState & Sensor has Controllable");
			if ((hasControlPoint && WFTNP_ControlPoint != null && WahooUtility.CompareUUID(WFTNP_ControlPoint, "00002ad9-0000-1000-8000-00805f9b34fb")) || (WFTNP_WriteCharacteristic != null && WahooUtility.CompareUUID(WFTNP_WriteCharacteristic, "6e40fec3-b5a3-f393-e0a9-e50e24dcca9e")))
			{
				Log("WFTNP_SetERGModeState 2ad9 is there & all Checks passed");
				WFTNP_WriteZeroGrade(WFTNP_ControlPoint);
			}
			else if (WFTNP_WriteCharacteristic != null && WahooUtility.CompareUUID(WFTNP_WriteCharacteristic, "a026e005-0a7d-4ab3-97fa-f1500f9feb8b"))
			{
				WahooUtility.WriteBytes(WFTNP_Stream, WahooUtility.RequestErgometer(WFTNP_SequenceNumber++));
			}
		}
	}

	public void WFTNP_SetSensorERGPower(int power)
	{
		Log($"WFTNP_SetSensorERGPower: {power} + isConnected {isConnected} + hasControllable {features.hasControllable} + isErg {bERGModeState}");
		if (!isConnected || !features.hasControllable || !bERGModeState)
		{
			return;
		}
		if (hasControlPoint && WFTNP_ControlPoint != null && WahooUtility.CompareUUID(WFTNP_ControlPoint, "00002ad9-0000-1000-8000-00805f9b34fb"))
		{
			Log($"WFTNP_SetSensorERGPower // 2ad9 and FTMS PTSS? {fitnessMachineFeature.PowerTargetSettingSupported} #####");
			if (fitnessMachineFeature.PowerTargetSettingSupported)
			{
				WahooUtility.WriteBytes(WFTNP_Stream, WahooUtility.SetErgometerTargetPower(WFTNP_SequenceNumber++, "00002ad9-0000-1000-8000-00805f9b34fb", power));
			}
		}
		else if (WFTNP_WriteCharacteristic != null && WahooUtility.CompareUUID(WFTNP_WriteCharacteristic, "6e40fec3-b5a3-f393-e0a9-e50e24dcca9e"))
		{
			WahooUtility.WriteBytes(WFTNP_Stream, WahooUtility.SetErgometerTargetPower(WFTNP_SequenceNumber++, "6e40fec3-b5a3-f393-e0a9-e50e24dcca9e", power));
		}
		else if (WFTNP_WriteCharacteristic != null && WahooUtility.CompareUUID(WFTNP_WriteCharacteristic, "a026e005-0a7d-4ab3-97fa-f1500f9feb8b"))
		{
			Log("WFTNP_SetSensorERGPower // a026e005");
			WahooUtility.WriteBytes(WFTNP_Stream, WahooUtility.SetErgometerTargetPower(WFTNP_SequenceNumber++, "a026e005-0a7d-4ab3-97fa-f1500f9feb8b", power));
		}
	}

	public void WFTNP_SetSensorERGModeState(bool state)
	{
		Log(string.Format("WFTNP_SetSensorERGModeState: {0} | bERGModeState {1} | Name:{2}", state ? "TRUE" : "FALSE", bERGModeState, sensorName));
		if (isConnected && features.hasControllable && bERGModeState != state)
		{
			Log($"WFTNP_SetSensorERGModeState & Sensor has Controllable & new bERGModeState + FTMS PTSS? {fitnessMachineFeature.PowerTargetSettingSupported}");
			if (hasControlPoint && WFTNP_ControlPoint != null && WahooUtility.CompareUUID(WFTNP_ControlPoint, "00002ad9-0000-1000-8000-00805f9b34fb") && fitnessMachineFeature.PowerTargetSettingSupported)
			{
				WFTNP_SetERGModeState(state);
			}
		}
		else if (WFTNP_WriteCharacteristic != null && WahooUtility.CompareUUID(WFTNP_WriteCharacteristic, "6e40fec3-b5a3-f393-e0a9-e50e24dcca9e"))
		{
			WFTNP_SetERGModeState(state);
		}
		else if (WFTNP_WriteCharacteristic != null && WahooUtility.CompareUUID(WFTNP_WriteCharacteristic, "a026e005-0a7d-4ab3-97fa-f1500f9feb8b"))
		{
			WFTNP_SetERGModeState(state);
		}
	}

	public bool WFTNP_GetSensorERGModeState()
	{
		Log("WFTNP_GetSensorERGModeState");
		if (isConnected)
		{
			if (hasControlPoint && WFTNP_ControlPoint != null && WahooUtility.CompareUUID(WFTNP_ControlPoint, "00002ad9-0000-1000-8000-00805f9b34fb"))
			{
				Log($"WFTNP_GetSensorERGModeState + FTMS PTSS? {fitnessMachineFeature.PowerTargetSettingSupported} + bERGModeState {bERGModeState}");
				if (fitnessMachineFeature.PowerTargetSettingSupported)
				{
					return bERGModeState;
				}
			}
			else
			{
				if (WFTNP_WriteCharacteristic != null && WahooUtility.CompareUUID(WFTNP_WriteCharacteristic, "6e40fec3-b5a3-f393-e0a9-e50e24dcca9e"))
				{
					return bERGModeState;
				}
				if (WFTNP_WriteCharacteristic != null && WahooUtility.CompareUUID(WFTNP_WriteCharacteristic, "a026e005-0a7d-4ab3-97fa-f1500f9feb8b"))
				{
					return bERGModeState;
				}
			}
		}
		return false;
	}

	public void WFTNP_StartCalibration()
	{
		if (isConnected && features.hasControllable && hasControlPoint && WFTNP_ControlPoint != null && WahooUtility.CompareUUID(WFTNP_ControlPoint, "00002ad9-0000-1000-8000-00805f9b34fb") && fitnessMachineFeature.SpinDownControlSupported)
		{
			WahooUtility.WriteBytes(WFTNP_Stream, WahooUtility.RequestSpinDown(WFTNP_SequenceNumber++));
		}
	}

	public void WFTNP_SetCalibrationState(bool state)
	{
		bCalibrationState = state;
		if (!bCalibrationState && isConnected && hasControlPoint && WFTNP_ControlPoint != null)
		{
			WFTNP_WriteZeroGrade(hasControlPoint ? WFTNP_ControlPoint : WFTNP_WriteCharacteristic);
		}
	}

	public bool WFTNP_GetCalibrationState()
	{
		if (isConnected && features.hasControllable && hasControlPoint && WFTNP_ControlPoint != null && WahooUtility.CompareUUID(WFTNP_ControlPoint, "00002ad9-0000-1000-8000-00805f9b34fb") && fitnessMachineFeature.SpinDownControlSupported)
		{
			return bCalibrationState;
		}
		return false;
	}

	public CalibrationData WFTNP_GetCalibrationData()
	{
		if (isConnected && features.hasControllable && hasControlPoint && WFTNP_ControlPoint != null && WahooUtility.CompareUUID(WFTNP_ControlPoint, "00002ad9-0000-1000-8000-00805f9b34fb") && fitnessMachineFeature.SpinDownControlSupported)
		{
			return calibrationData;
		}
		return default(CalibrationData);
	}

	public void QuickDisconnect()
	{
		WFTNP_ForceDisconnect();
	}

	public void Disconnect()
	{
		WFTNP_Disconnect();
	}

	public ulong GetIdentifier()
	{
		return identifier;
	}

	public bool IsDeviceConnected()
	{
		return isConnected;
	}

	public void WFTNP_StartCheckReconnectivity()
	{
		if (ShouldTryToReconnect)
		{
			StopCheckReconnectivity();
			Log("WFTNP_StartCheckReconnectivity");
			reconnectTimer = new System.Timers.Timer(3000.0);
			reconnectTimer.Elapsed += CheckReconnectivityTimer_Elapsed;
			reconnectTimer.AutoReset = false;
			reconnectTimer.Start();
		}
	}

	public void StopCheckReconnectivity()
	{
		if (reconnectTimer != null)
		{
			Log("StopCheckReconnectivity");
			reconnectTimer.Elapsed -= CheckReconnectivityTimer_Elapsed;
			reconnectTimer.Stop();
			reconnectTimer.Close();
			reconnectTimer = null;
		}
	}

	public void TryToReconnect()
	{
		if (!ShouldTryToReconnect)
		{
			return;
		}
		Log("TryToReconnect - is trying to conenct");
		foreach (KeyValuePair<string, int> item in WFTNP_Notifications.ToList())
		{
			WFTNP_Notifications[item.Key] = 0;
		}
		Connect();
	}

	private void CheckReconnectivityTimer_Elapsed(object sender, ElapsedEventArgs e)
	{
		TryToReconnect();
	}

	private void Log(string msg)
	{
		if (Constants.isDebugMode && DelegateCallbacks.LoggerCallback != null)
		{
			DelegateCallbacks.LoggerCallback($"DCDevice::{msg} // ThreadID:: {Thread.CurrentThread.ManagedThreadId}");
		}
	}
}
