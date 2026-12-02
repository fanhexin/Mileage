using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using ConnectivityConstants;
using Windows.Devices.Bluetooth.GenericAttributeProfile;
using Windows.Devices.Enumeration;
using Windows.Security.Cryptography;
using Windows.Storage.Streams;

namespace BluetoothUtility;

public class BluetoothLEAttributeDisplay
{
	public static class Utilities
	{
		public static ushort ConvertUuidToShortId(Guid uuid)
		{
			byte[] array = uuid.ToByteArray();
			return (ushort)(array[0] | (array[1] << 8));
		}

		public static byte[] ReadBufferToBytes(IBuffer buffer)
		{
			uint length = buffer.Length;
			byte[] array = new byte[length];
			DataReader val = DataReader.FromBuffer(buffer);
			try
			{
				val.ReadBytes(array);
				return array;
			}
			finally
			{
				((IDisposable)val)?.Dispose();
			}
		}

		public static string FormatValue(IBuffer buffer, DataFormat format)
		{
			byte[] array = default(byte[]);
			CryptographicBuffer.CopyToByteArray(buffer, ref array);
			switch (format)
			{
			case DataFormat.ASCII:
				return Encoding.ASCII.GetString(array);
			case DataFormat.UTF8:
				return Encoding.UTF8.GetString(array);
			case DataFormat.Dec:
				return string.Join("", array.Select((byte b) => b.ToString("00")));
			case DataFormat.Hex:
				return BitConverter.ToString(array).Replace("-", "");
			case DataFormat.Bin:
			{
				string text = string.Empty;
				byte[] array2 = array;
				foreach (byte b2 in array2)
				{
					text += Convert.ToString(b2, 2).PadLeft(8, '0');
				}
				return text;
			}
			default:
				return Encoding.ASCII.GetString(array);
			}
		}

		public static IBuffer FormatData(string data, DataFormat format)
		{
			//IL_005d: Unknown result type (might be due to invalid IL or missing references)
			//IL_0063: Expected O, but got Unknown
			try
			{
				if (format == DataFormat.ASCII || format == DataFormat.UTF8)
				{
					return CryptographicBuffer.ConvertStringToBinary(data, (BinaryStringEncoding)0);
				}
				string[] array = data.Split(new char[1] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
				byte[] array2 = new byte[array.Length];
				for (int i = 0; i < array.Length; i++)
				{
					array2[i] = Convert.ToByte(array[i], format switch
					{
						DataFormat.Hex => 16, 
						DataFormat.Dec => 10, 
						_ => 2, 
					});
				}
				DataWriter val = new DataWriter();
				val.put_ByteOrder((ByteOrder)0);
				val.WriteBytes(array2);
				return val.DetachBuffer();
			}
			catch (Exception ex)
			{
				Console.WriteLine(ex.Message);
				return null;
			}
		}

		public static string GetIdByNameOrNumber(object collection, string name)
		{
			Console.WriteLine("inside GetIdByNameOrNumber -- name:{0}", name);
			string result = string.Empty;
			if (name[0] == '#')
			{
				int result2 = -1;
				if (int.TryParse(name.Substring(1), out result2))
				{
					if (collection is List<DeviceInformation>)
					{
						if (0 <= result2 && result2 < (collection as List<DeviceInformation>).Count)
						{
							result = (collection as List<DeviceInformation>)[result2].Id;
						}
						else if (Console.IsOutputRedirected)
						{
							Console.WriteLine("Device number {0:00} is not in device list range", result2);
						}
					}
					else if (0 <= result2 && result2 < (collection as List<BluetoothLEAttributeDisplay>).Count)
					{
						result = (collection as List<BluetoothLEAttributeDisplay>)[result2].Name;
					}
				}
				else if (!Console.IsOutputRedirected)
				{
					Console.WriteLine("Invalid device number {0}", name.Substring(1));
				}
			}
			else if (collection is List<DeviceInformation>)
			{
				List<DeviceInformation> list = (collection as List<DeviceInformation>).Where((DeviceInformation d) => d.Name.ToLower().StartsWith(name.ToLower())).ToList();
				if (list.Count == 0)
				{
					if (!Console.IsOutputRedirected)
					{
						Console.WriteLine("Can not connect to {0}.", name);
					}
				}
				else if (list.Count == 1)
				{
					result = list.First().Id;
				}
				else if (!Console.IsOutputRedirected)
				{
					Console.WriteLine("Found multiple devices with names started from {0}. Please provide an exact name.", name);
				}
			}
			else
			{
				List<BluetoothLEAttributeDisplay> list2 = (collection as List<BluetoothLEAttributeDisplay>).Where((BluetoothLEAttributeDisplay d) => d.Name.ToLower().StartsWith(name.ToLower())).ToList();
				if (list2.Count == 0)
				{
					if (Console.IsOutputRedirected)
					{
						Console.WriteLine("No service/characteristic found by name {0}.", name);
					}
				}
				else if (list2.Count == 1)
				{
					result = list2.First().Name;
				}
				else if (Console.IsOutputRedirected)
				{
					Console.WriteLine("Found multiple services/characteristic with names started from {0}. Please provide an exact name.", name);
				}
			}
			return result;
		}
	}

	public GattCharacteristic characteristic;

	public GattDescriptor descriptor;

	public GattDeviceService service;

	public bool isCharacteristicSubscribedForValueChanged;

	public string Chars => (CanRead ? "R" : " ") + (CanWrite ? "W" : " ") + (CanNotify ? "N" : " ");

	public bool CanRead
	{
		get
		{
			//IL_0010: Unknown result type (might be due to invalid IL or missing references)
			if (characteristic == null)
			{
				return false;
			}
			return ((Enum)characteristic.CharacteristicProperties).HasFlag((Enum)(object)(GattCharacteristicProperties)2);
		}
	}

	public bool CanWrite
	{
		get
		{
			//IL_000e: Unknown result type (might be due to invalid IL or missing references)
			//IL_002b: Unknown result type (might be due to invalid IL or missing references)
			//IL_0048: Unknown result type (might be due to invalid IL or missing references)
			//IL_0069: Unknown result type (might be due to invalid IL or missing references)
			if (characteristic != null)
			{
				if (!((Enum)characteristic.CharacteristicProperties).HasFlag((Enum)(object)(GattCharacteristicProperties)8) && !((Enum)characteristic.CharacteristicProperties).HasFlag((Enum)(object)(GattCharacteristicProperties)4) && !((Enum)characteristic.CharacteristicProperties).HasFlag((Enum)(object)(GattCharacteristicProperties)256))
				{
					return ((Enum)characteristic.CharacteristicProperties).HasFlag((Enum)(object)(GattCharacteristicProperties)512);
				}
				return true;
			}
			return false;
		}
	}

	public bool CanNotify
	{
		get
		{
			//IL_000e: Unknown result type (might be due to invalid IL or missing references)
			if (characteristic != null)
			{
				return ((Enum)characteristic.CharacteristicProperties).HasFlag((Enum)(object)(GattCharacteristicProperties)16);
			}
			return false;
		}
	}

	public string Name
	{
		get
		{
			switch (AttributeDisplayType)
			{
			case AttributeType.Service:
				if (IsSigDefinedUuid(service.Uuid))
				{
					if (Enum.TryParse<GattNativeServiceUuid>(Utilities.ConvertUuidToShortId(service.Uuid).ToString(), out var result2))
					{
						return result2.ToString();
					}
					break;
				}
				return "Custom Service: " + service.Uuid.ToString();
			case AttributeType.Characteristic:
				if (IsSigDefinedUuid(characteristic.Uuid))
				{
					if (Enum.TryParse<GattNativeCharacteristicUuid>(Utilities.ConvertUuidToShortId(characteristic.Uuid).ToString(), out var result))
					{
						return result.ToString();
					}
					break;
				}
				if (!string.IsNullOrEmpty(characteristic.UserDescription))
				{
					return characteristic.UserDescription;
				}
				return "Custom Characteristic: " + characteristic.Uuid.ToString();
			}
			return "Invalid";
		}
	}

	public AttributeType AttributeDisplayType { get; }

	public BluetoothLEAttributeDisplay(GattDeviceService service)
	{
		this.service = service;
		AttributeDisplayType = AttributeType.Service;
	}

	public BluetoothLEAttributeDisplay(GattCharacteristic characteristic)
	{
		this.characteristic = characteristic;
		AttributeDisplayType = AttributeType.Characteristic;
		isCharacteristicSubscribedForValueChanged = false;
	}

	private static bool IsSigDefinedUuid(Guid uuid)
	{
		Guid guid = new Guid("00000000-0000-1000-8000-00805F9B34FB");
		byte[] array = uuid.ToByteArray();
		array[0] = 0;
		array[1] = 0;
		Guid guid2 = new Guid(array);
		return guid2 == guid;
	}
}
