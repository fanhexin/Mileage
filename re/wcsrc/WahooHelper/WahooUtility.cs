using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Sockets;
using System.Text;
using ConnectivityConstants;

namespace WahooHelper;

public static class WahooUtility
{
	public const string LOCAL_NETWORK_SUB_NET_MATCH = "192.168";

	public const string BLUETOOTH_SIG_BASE_UUID = "0000XXXX-0000-1000-8000-00805F9B34FB";

	public const int BLUETOOTH_SIG_BASE_UUID_SIZE = 16;

	public const string SERVICE_TYPE = "_wahoo-fitness-tnp._tcp.";

	public const string OPEN_BIKE_CONTROL_SERVICE = "_openbikecontrol._tcp.";

	public const int PORT = 36866;

	public const int NETWORK_REGISTRATION_TIME = 35;

	public const int ADDRESS_RESOLUTION_TIME = 30;

	public const int NETWORK_PACKET_SIZE = 1024;

	public const int HEADER_SIZE = 6;

	public const int CHARACTERISTIC_DEFINITION_DATA_STRUCTURE_SIZE = 17;

	public const int CHARACTERISTIC_PROPERTY_SIZE = 1;

	public const byte MESSAGE_VERSION = 1;

	public const byte CHARACTERISTIC_ENABLE = 1;

	public const byte CHARACTERISTIC_DISABLE = 0;

	public const int REQUEST_COMPLETED_SUCCESSFULLY = 0;

	public const int UNKNOWN_MESSAGE_TYPE = 1;

	public const int UNEXPECTED_ERROR = 2;

	public const int SERVICE_NOT_FOUND = 3;

	public const int CHARACTERISTIC_NOT_FOUND = 4;

	public const int CHARACTERISTIC_OPERATION_NOT_SUPPORTED = 5;

	public const int CHARACTERISTIC_WRITE_FAILED = 6;

	public const int UNKNOWN_PROTOCOL_VERSION = 7;

	public const byte DISCOVER_SERVICES = 1;

	public const byte DISCOVER_CHARACTERISTICS = 2;

	public const byte READ_CHARACTERISTICS = 3;

	public const byte WRITE_CHARACTERISTICS = 4;

	public const byte ENABLE_CHARACTERISTIC_NOTIFICATIONS = 5;

	public const byte CHARACTERISTIC_NOTIFICATIONS = 6;

	public static byte[] CreateNetworkMessage(int _sequenceNumber, byte _messageId, string _uuid, byte[] _bytes)
	{
		_sequenceNumber++;
		if (_sequenceNumber > 255)
		{
			_sequenceNumber = 0;
		}
		int num = 0;
		if (_uuid != null && _uuid.Length > 0)
		{
			num = (16 + ((_bytes != null) ? _bytes.Length : 0)) & 0xFFFF;
		}
		List<byte> list = new List<byte>
		{
			1,
			_messageId,
			(byte)(_sequenceNumber & 0xFF),
			0,
			(byte)((num & 0xFF) >> 8),
			(byte)(num & 0xFF)
		};
		if (_uuid != null && _uuid.Length > 0)
		{
			list.AddRange(ConvertHexStringToBytes(_uuid.Replace("-", "")));
			if (_bytes != null && _bytes.Length != 0)
			{
				list.AddRange(_bytes);
			}
		}
		return list.ToArray();
	}

	public static byte[] AssureNetworkMessage(int _sequenceNumber, byte[] _data)
	{
		if (_data == null || _data.Length == 0)
		{
			return null;
		}
		int num = _data.Length;
		int num2 = 1024 / num;
		List<byte> list = new List<byte>();
		list.AddRange(_data);
		List<byte> list2 = new List<byte>(num2 * num);
		for (int i = 0; i < num2; i++)
		{
			_sequenceNumber++;
			if (_sequenceNumber > 255)
			{
				_sequenceNumber = 0;
			}
			list[2] = (byte)(_sequenceNumber & 0xFF);
			list2.AddRange(list);
		}
		list = null;
		return list2.ToArray();
	}

	public static byte[] DiscoverServices(int _sequenceNumber)
	{
		_sequenceNumber++;
		if (_sequenceNumber > 255)
		{
			_sequenceNumber = 0;
		}
		return new byte[6]
		{
			1,
			1,
			(byte)(_sequenceNumber & 0xFF),
			0,
			0,
			0
		};
	}

	public static byte[] DiscoverCharacteristics(int _sequenceNumber, string _uuid)
	{
		_sequenceNumber++;
		if (_sequenceNumber > 255)
		{
			_sequenceNumber = 0;
		}
		List<byte> list = new List<byte>
		{
			1,
			2,
			(byte)(_sequenceNumber & 0xFF),
			0,
			0,
			16
		};
		if (_uuid != null && _uuid.Length > 0)
		{
			list.AddRange(ConvertHexStringToBytes(_uuid.Replace("-", "")));
		}
		return list.ToArray();
	}

	public static byte[] ReadCharacteristic(int _sequenceNumber, string _uuid)
	{
		_sequenceNumber++;
		if (_sequenceNumber > 255)
		{
			_sequenceNumber = 0;
		}
		List<byte> list = new List<byte>
		{
			1,
			3,
			(byte)(_sequenceNumber & 0xFF),
			0,
			0,
			16
		};
		if (_uuid != null && _uuid.Length > 0)
		{
			list.AddRange(ConvertHexStringToBytes(_uuid.Replace("-", "")));
		}
		return list.ToArray();
	}

	public static byte[] WriteCharacteristic(int _sequenceNumber, string _uuid, int _windSpeed, int _grade, byte _coefficientOfRollingResistance, byte _windResistanceCoefficient)
	{
		_sequenceNumber++;
		if (_sequenceNumber > 255)
		{
			_sequenceNumber = 0;
		}
		if (CompareUUID(_uuid, "00002ad9-0000-1000-8000-00805f9b34fb"))
		{
			List<byte> list = new List<byte>
			{
				1,
				4,
				(byte)(_sequenceNumber & 0xFF),
				0,
				0,
				23
			};
			if (_uuid != null && _uuid.Length > 0)
			{
				list.AddRange(ConvertHexStringToBytes(_uuid.Replace("-", "")));
				byte[] collection = new byte[7]
				{
					17,
					Functions.GetBytes(_windSpeed, index: false),
					Functions.GetBytes(_windSpeed, index: true),
					Functions.GetBytes(_grade, index: false),
					Functions.GetBytes(_grade, index: true),
					_coefficientOfRollingResistance,
					_windResistanceCoefficient
				};
				list.AddRange(collection);
			}
			Functions.Log($"WahooUtility - WriteCharacteristic({_uuid} {_windSpeed} {_grade} {_coefficientOfRollingResistance}({_coefficientOfRollingResistance}) {_windResistanceCoefficient}({_windResistanceCoefficient})) - Data: {BytesToHexString(list.ToArray())}");
			return list.ToArray();
		}
		if (CompareUUID(_uuid, "a026e005-0a7d-4ab3-97fa-f1500f9feb8b"))
		{
			List<byte> list2 = new List<byte>
			{
				1,
				4,
				(byte)(_sequenceNumber & 0xFF),
				0,
				0,
				19
			};
			if (_uuid != null && _uuid.Length > 0)
			{
				list2.AddRange(ConvertHexStringToBytes(_uuid.Replace("-", "")));
				byte[] collection2 = new byte[3]
				{
					70,
					Functions.GetBytes(_grade, index: false),
					Functions.GetBytes(_grade, index: true)
				};
				list2.AddRange(collection2);
			}
			Functions.Log($"WahooUtility - WriteCharacteristic({_uuid} {_windSpeed} {_grade} {_coefficientOfRollingResistance}({_coefficientOfRollingResistance}) {_windResistanceCoefficient}({_windResistanceCoefficient})) - Data: {BytesToHexString(list2.ToArray())}");
			return list2.ToArray();
		}
		if (CompareUUID(_uuid, "6e40fec3-b5a3-f393-e0a9-e50e24dcca9e"))
		{
			List<byte> list3 = new List<byte>
			{
				1,
				4,
				(byte)(_sequenceNumber & 0xFF),
				0,
				0,
				29
			};
			if (_uuid != null && _uuid.Length > 0)
			{
				list3.AddRange(ConvertHexStringToBytes(_uuid.Replace("-", "")));
				byte[] obj = new byte[13]
				{
					164, 9, 79, 5, 51, 255, 255, 255, 255, 0,
					0, 0, 0
				};
				obj[9] = Functions.GetBytes(_grade, index: false);
				obj[10] = Functions.GetBytes(_grade, index: true);
				obj[11] = _coefficientOfRollingResistance;
				byte[] array = obj;
				array[12] = Functions.CalculateXORCheckSum(array, 12);
				list3.AddRange(array);
			}
			Functions.Log($"WahooUtility - WriteCharacteristic({_uuid} {_windSpeed} {_grade} {_coefficientOfRollingResistance}({_coefficientOfRollingResistance}) {_windResistanceCoefficient}({_windResistanceCoefficient})) - Data: {BytesToHexString(list3.ToArray())}");
			return list3.ToArray();
		}
		return null;
	}

	public static byte[] EnableCharacteristicNotifications(int _sequenceNumber, string _uuid, byte _enable)
	{
		_sequenceNumber++;
		if (_sequenceNumber > 255)
		{
			_sequenceNumber = 0;
		}
		List<byte> list = new List<byte>
		{
			1,
			5,
			(byte)(_sequenceNumber & 0xFF),
			0,
			0,
			17
		};
		if (_uuid != null && _uuid.Length > 0)
		{
			list.AddRange(ConvertHexStringToBytes(_uuid.Replace("-", "")));
			list.Add(_enable);
		}
		return list.ToArray();
	}

	public static byte[] RequestControl(int _sequenceNumber)
	{
		_sequenceNumber++;
		if (_sequenceNumber > 255)
		{
			_sequenceNumber = 0;
		}
		List<byte> list = new List<byte>
		{
			1,
			4,
			(byte)(_sequenceNumber & 0xFF),
			0,
			0,
			17
		};
		list.AddRange(ConvertHexStringToBytes("00002ad9-0000-1000-8000-00805f9b34fb".Replace("-", "")));
		list.Add(0);
		Functions.Log("WahooUtility - RequestControl() - Data: " + BytesToHexString(list.ToArray()));
		return list.ToArray();
	}

	public static byte[] Reset(int _sequenceNumber)
	{
		_sequenceNumber++;
		if (_sequenceNumber > 255)
		{
			_sequenceNumber = 0;
		}
		List<byte> list = new List<byte>
		{
			1,
			4,
			(byte)(_sequenceNumber & 0xFF),
			0,
			0,
			17
		};
		list.AddRange(ConvertHexStringToBytes("00002ad9-0000-1000-8000-00805f9b34fb".Replace("-", "")));
		list.Add(1);
		Functions.Log("WahooUtility - Reset() - Data: " + BytesToHexString(list.ToArray()));
		return list.ToArray();
	}

	public static byte[] RequestSpinDown(int _sequenceNumber)
	{
		_sequenceNumber++;
		if (_sequenceNumber > 255)
		{
			_sequenceNumber = 0;
		}
		List<byte> list = new List<byte>
		{
			1,
			4,
			(byte)(_sequenceNumber & 0xFF),
			0,
			0,
			18
		};
		list.AddRange(ConvertHexStringToBytes("00002ad9-0000-1000-8000-00805f9b34fb".Replace("-", "")));
		list.AddRange(new byte[2] { 19, 1 });
		return list.ToArray();
	}

	public static byte[] RequestErgometer(int _sequenceNumber)
	{
		_sequenceNumber++;
		if (_sequenceNumber > 255)
		{
			_sequenceNumber = 0;
		}
		List<byte> list = new List<byte>
		{
			1,
			4,
			(byte)(_sequenceNumber & 0xFF),
			0,
			0,
			18
		};
		list.AddRange(ConvertHexStringToBytes("00002ad9-0000-1000-8000-00805f9b34fb".Replace("-", "")));
		list.AddRange(new byte[2] { 65, 1 });
		Functions.Log("WahooUtility - RequestErgometer() - Data: " + BytesToHexString(list.ToArray()));
		return list.ToArray();
	}

	public static byte[] SetErgometerTargetPower(int _sequenceNumber, string _uuid, int _power)
	{
		_sequenceNumber++;
		if (_sequenceNumber > 255)
		{
			_sequenceNumber = 0;
		}
		if (CompareUUID(_uuid, "00002ad9-0000-1000-8000-00805f9b34fb"))
		{
			List<byte> list = new List<byte>
			{
				1,
				4,
				(byte)(_sequenceNumber & 0xFF),
				0,
				0,
				19
			};
			list.AddRange(ConvertHexStringToBytes("00002ad9-0000-1000-8000-00805f9b34fb".Replace("-", "")));
			byte[] collection = new byte[3]
			{
				5,
				(byte)(_power & 0xFF),
				(byte)((_power & 0xFF00) >> 8)
			};
			list.AddRange(collection);
			Functions.Log($"WahooUtility - FTMS - SetErgometerTargetPower({_uuid}, {_power}) - Data: {BytesToHexString(list.ToArray())}");
			return list.ToArray();
		}
		if (CompareUUID(_uuid, "a026e005-0a7d-4ab3-97fa-f1500f9feb8b"))
		{
			List<byte> list2 = new List<byte>
			{
				1,
				4,
				(byte)(_sequenceNumber & 0xFF),
				0,
				0,
				19
			};
			list2.AddRange(ConvertHexStringToBytes("a026e005-0a7d-4ab3-97fa-f1500f9feb8b".Replace("-", "")));
			byte[] collection2 = new byte[3]
			{
				66,
				(byte)(_power & 0xFF),
				(byte)((_power & 0xFF00) >> 8)
			};
			list2.AddRange(collection2);
			Functions.Log($"WahooUtility - WAHO - SetErgometerTargetPower({_uuid}, {_power}) - Data: {BytesToHexString(list2.ToArray())}");
			return list2.ToArray();
		}
		if (CompareUUID(_uuid, "6e40fec3-b5a3-f393-e0a9-e50e24dcca9e"))
		{
			int num = _power * 4;
			List<byte> list3 = new List<byte>
			{
				1,
				4,
				(byte)(_sequenceNumber & 0xFF),
				0,
				0,
				29
			};
			list3.AddRange(ConvertHexStringToBytes("6e40fec3-b5a3-f393-e0a9-e50e24dcca9e".Replace("-", "")));
			List<byte> list4 = new List<byte>
			{
				164,
				9,
				79,
				5,
				49,
				byte.MaxValue,
				byte.MaxValue,
				byte.MaxValue,
				byte.MaxValue,
				byte.MaxValue,
				(byte)(num & 0xFF),
				(byte)((num & 0xFF00) >> 8)
			};
			byte item = Functions.CalculateXORCheckSum(list4.ToArray(), list4.Count);
			list4.Add(item);
			list3.AddRange(list4);
			return list3.ToArray();
		}
		return null;
	}

	public static bool WriteBytes(NetworkStream _output, byte[] _data)
	{
		Functions.Log($"WD_WriteGrade - _data byteArraySize? {_data.Length} + _output stream is null? {_output == null}");
		if (_output == null)
		{
			Functions.Log("WahooUtility - WriteBytes - _output is null in the parameter.");
			return false;
		}
		if (_data == null || _data.Length == 0)
		{
			Functions.Log("WahooUtility - WriteBytes - _data is null or empty in the parameter.");
			return false;
		}
		try
		{
			_output.Write(_data, 0, _data.Length);
			_output.Flush();
			return true;
		}
		catch (ArgumentNullException ex)
		{
			Functions.Log("WahooUtility - WriteBytes - ArgumentNullException - " + ex.Message);
		}
		catch (ArgumentOutOfRangeException ex2)
		{
			Functions.Log("WahooUtility - WriteBytes - ArgumentOutOfRangeException - " + ex2.Message);
		}
		catch (ObjectDisposedException ex3)
		{
			Functions.Log("WahooUtility - WriteBytes - ObjectDisposedException - " + ex3.Message);
		}
		catch (InvalidOperationException ex4)
		{
			Functions.Log("WahooUtility - WriteBytes - InvalidOperationException - " + ex4.Message);
		}
		catch (IOException ex5)
		{
			Functions.Log("WahooUtility - WriteBytes - IOException - " + ex5.Message);
			if (ex5.InnerException != null && ex5.InnerException is SocketException)
			{
				SocketException ex6 = (SocketException)ex5.InnerException;
				Functions.Log($"WahooUtility - WriteBytes - SocketException - {ex6.Message} | ErrorCode: {ex6.ErrorCode}");
				Functions.Log("WahooUtility - WriteBytes - ErrorCodes - https://docs.microsoft.com/en-us/windows/win32/winsock/windows-sockets-error-codes-2");
			}
		}
		return false;
	}

	public static string BytesToHexString(byte[] _bytes)
	{
		StringBuilder stringBuilder = new StringBuilder();
		for (int i = 0; i < _bytes.Length; i++)
		{
			stringBuilder.Append($"{_bytes[i]:x2}");
		}
		return stringBuilder.ToString();
	}

	public static string BytesToHexString(byte[] _bytes, int _length)
	{
		StringBuilder stringBuilder = new StringBuilder();
		for (int i = 0; i < _length; i++)
		{
			stringBuilder.Append($"{_bytes[i]:x2}");
		}
		return stringBuilder.ToString();
	}

	public static bool CompareUUID(string _uuidA, string _uuidB)
	{
		string text = ValidateUUID(_uuidA);
		string value = ValidateUUID(_uuidB);
		return text.Equals(value);
	}

	public static string ValidateUUID(string _uuid)
	{
		if (_uuid == null || _uuid.Length == 0)
		{
			return null;
		}
		string text = "";
		if (_uuid.Length == 36)
		{
			return _uuid.ToUpper();
		}
		if (_uuid.Length == 32)
		{
			return _uuid.Substring(0, 8) + "-" + _uuid.Substring(8, 4) + "-" + _uuid.Substring(12, 4) + "-" + _uuid.Substring(16, 4) + "-" + _uuid.Substring(20, 12).ToUpper();
		}
		if (_uuid.Length == 4)
		{
			return "0000XXXX-0000-1000-8000-00805F9B34FB".Substring(0, 4) + _uuid + "0000XXXX-0000-1000-8000-00805F9B34FB".Substring(8, "0000XXXX-0000-1000-8000-00805F9B34FB".Length - 8).ToUpper();
		}
		return null;
	}

	public static string CovertHexStringToString(string hex)
	{
		byte[] array = new byte[hex.Length / 2];
		for (int i = 0; i < array.Length; i++)
		{
			array[i] = Convert.ToByte(hex.Substring(i * 2, 2), 16);
		}
		return Encoding.UTF8.GetString(array);
	}

	public static byte[] ConvertHexStringToBytes(string hex)
	{
		return (from x in Enumerable.Range(0, hex.Length)
			where x % 2 == 0
			select Convert.ToByte(hex.Substring(x, 2), 16)).ToArray();
	}
}
